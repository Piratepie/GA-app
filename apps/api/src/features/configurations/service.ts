import {
  type AdminConfiguration,
  EMAIL_TEMPLATE_KEYS,
  EMAIL_TEMPLATE_METADATA,
  type EmailTemplateDto,
  type EmailTemplateKey,
  EmailTemplateKeySchema,
  type EmailTemplatePreview,
  type ListChange,
  MAJORITY_RULES,
  PRISMA_TO_EMAIL_TEMPLATE_KEY,
  type PublicConfiguration,
  parseGaRules,
  parseMajorities,
  type UpdateConfigurationInput,
  type UpdateEmailTemplateInput,
  type UserListItem,
  type UsersOriginDisplay,
} from '@ga-app/shared';
import { parseRoleMapping } from '../../core/auth/service.js';
import { iso } from '../../core/dates.js';
import { badRequest, conflict } from '../../core/errors.js';
import {
  DEFAULT_EMAIL_TEMPLATES,
  getSampleEmailVariables,
  type MailService,
  renderEmailTemplate,
} from '../../core/mail/index.js';
import type { RealtimeHub } from '../../core/realtime/hub.js';
import { type Env, isDevAuthEnabled, isOAuthEnabled } from '../../env.js';
import type { AppConfiguration, EmailTemplate, User } from '../../generated/prisma/client.js';
import type { ConfigurationsRepository } from './repository.js';

/** ESN usernames are stored in lower case. */
function normalizePeople(change: ListChange = { add: [], remove: [] }): ListChange {
  return {
    add: change.add.map((id) => id.toLowerCase()),
    remove: change.remove.map((id) => id.toLowerCase()),
  };
}

/** Compares without looking at capitals, but keeps a name as somebody typed it. */
function changeList(current: readonly string[], change?: ListChange): string[] {
  const names = new Map(current.map((name) => [name.toLowerCase(), name]));
  for (const name of change?.remove ?? []) names.delete(name.toLowerCase());
  for (const name of change?.add ?? []) {
    if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  return [...names.values()];
}

function buildPublicProjection(config: AppConfiguration, env: Env): PublicConfiguration {
  return {
    appTitle: config.appTitle,
    appSubtitle: config.appSubtitle,
    supportEmail: config.supportEmail,
    appLogoMediaId: config.appLogoMediaId,
    appLogoUrl: config.appLogoMediaId ? `/api/v1/media/images/${config.appLogoMediaId}` : null,
    appLogoDarkMediaId: config.appLogoDarkMediaId,
    appLogoDarkUrl: config.appLogoDarkMediaId
      ? `/api/v1/media/images/${config.appLogoDarkMediaId}`
      : null,
    timezone: config.timezone,
    usersOriginDisplay: config.usersOriginDisplay as UsersOriginDisplay,
    hideQATopics: config.hideQATopics,
    hideOpportunities: config.hideOpportunities,
    hideVoting: config.hideVoting,
    hideAgenda: config.hideAgenda,
    hideProposals: config.hideProposals,
    hideBadges: config.hideBadges,
    hidePush: config.hidePush,
    enabledLanguages: config.enabledLanguages,
    defaultLanguage: config.defaultLanguage,
    votingEntityLabel: config.votingEntityLabel,
    majorities: parseMajorities(config.majorities),
    equalVoteShare: parseGaRules(config.gaRules).equalVoteShare,
    privacyPolicyUrl: config.privacyPolicyUrl,
    legalEntityName: config.legalEntityName,
    authProviders: {
      cas: true,
      oauth: isOAuthEnabled(env),
      dev: isDevAuthEnabled(env),
    },
  };
}

function toEmailTemplateDto(
  key: EmailTemplateKey,
  locale: string,
  row: EmailTemplate | null,
): EmailTemplateDto {
  const meta = EMAIL_TEMPLATE_METADATA[key];
  const fallback = DEFAULT_EMAIL_TEMPLATES[key];
  return {
    id: row?.id ?? null,
    key,
    locale,
    title: meta.title,
    description: meta.description,
    subject: row?.subject ?? fallback.subject,
    bodyMjml: row?.bodyMjml ?? fallback.bodyMjml,
    availableVariables: [...meta.variables],
    updatedAt: row ? row.updatedAt.toISOString() : null,
    updatedByUserId: row?.updatedByUserId ?? null,
  };
}

export class ConfigurationsService {
  constructor(
    private readonly repo: ConfigurationsRepository,
    private readonly env: Env,
    private readonly mail: MailService,
    private readonly realtime: RealtimeHub,
  ) {}

  async getPublicConfiguration(): Promise<PublicConfiguration> {
    const config = await this.repo.getOrCreateConfiguration();
    return buildPublicProjection(config, this.env);
  }

  async getAdminConfiguration(): Promise<AdminConfiguration> {
    const [config, roles, teamAdministrators] = await Promise.all([
      this.repo.getOrCreateConfiguration(),
      this.repo.getRoleLists(),
      this.repo.getTeamAdministrators(),
    ]);

    return {
      ...buildPublicProjection(config, this.env),
      administrators: roles.administrators,
      teamAdministrators,
      dashboardManagers: roles.dashboardManagers,
      opportunitiesManagers: roles.opportunitiesManagers,
      bannedUsers: roles.bannedUsers,
      allowedCountries: config.allowedCountries,
      allowedSections: config.allowedSections,
      openLoginConfirmed: config.openLoginConfirmed,
      gaCtAreAdministrators: config.gaCtAreAdministrators,
      roleMapping: parseRoleMapping(config.roleMapping),
      gaRules: parseGaRules(config.gaRules),
      personalDataRetentionMonths: config.personalDataRetentionMonths,
      voterAddressMonths: config.voterAddressMonths,
      personalDataDeletionFrom: iso(config.personalDataDeletionFrom),
      statisticsSmallestGroup: config.statisticsSmallestGroup,
      unusedAccountMonths: config.unusedAccountMonths,
      activityLogMonths: config.activityLogMonths,
      updatedAt: config.updatedAt.toISOString(),
    };
  }

  async updateConfiguration(input: UpdateConfigurationInput): Promise<AdminConfiguration> {
    const {
      administrators,
      dashboardManagers,
      opportunitiesManagers,
      bannedUsers,
      allowedCountries,
      allowedSections,
      roleMapping,
      gaRules,
      majorities: majorityChange,
      ...settings
    } = input;

    for (const mediaId of [input.appLogoMediaId, input.appLogoDarkMediaId]) {
      if (mediaId && !(await this.repo.verifyImageMediaExists(mediaId))) {
        throw badRequest('INVALID_LOGO_MEDIA', 'Specified logo image does not exist');
      }
    }

    const banned = normalizePeople(bannedUsers);
    await this.repo.updateConfiguration(
      {
        isAdmin: normalizePeople(administrators),
        isDashboardManager: normalizePeople(dashboardManagers),
        isOpportunitiesManager: normalizePeople(opportunitiesManagers),
        isBanned: banned,
      },
      (current) => {
        const enabledLanguages = settings.enabledLanguages ?? current.enabledLanguages;
        if (!enabledLanguages.includes(settings.defaultLanguage ?? current.defaultLanguage)) {
          throw badRequest(
            'DEFAULT_LANGUAGE_NOT_ENABLED',
            'Default language must be included in enabled languages',
          );
        }
        const before = [...current.allowedCountries, ...current.allowedSections];
        const countries = changeList(current.allowedCountries, allowedCountries);
        const sections = changeList(current.allowedSections, allowedSections);
        // Two people who each remove a different name must not open the app to everybody
        const opensLogin = before.length > 0 && countries.length + sections.length === 0;
        if (opensLogin && !settings.openLoginConfirmed) {
          throw badRequest(
            'OPEN_LOGIN_NOT_CONFIRMED',
            'Without a country or section everybody can sign in: confirm it with openLoginConfirmed',
          );
        }
        const rules = { ...parseGaRules(current.gaRules), ...gaRules };
        const stored = parseMajorities(current.majorities);
        if (majorityChange && JSON.stringify(majorityChange.from) !== JSON.stringify(stored)) {
          throw conflict('MAJORITIES_CHANGED', 'Somebody else changed the majorities');
        }
        const majorities = majorityChange?.to ?? stored;
        if (MAJORITY_RULES.some((rule) => !majorities.some(({ id }) => id === rules[rule]))) {
          throw badRequest('MAJORITY_IN_USE', 'One of the assembly rules needs this majority');
        }
        return {
          ...settings,
          allowedCountries: countries,
          allowedSections: sections,
          roleMapping: { ...parseRoleMapping(current.roleMapping), ...roleMapping },
          gaRules: rules,
          ...(majorityChange && { majorities }),
        };
      },
    );

    for (const userId of banned.add) this.realtime.evictUser(userId);
    const updated = await this.getAdminConfiguration();
    this.realtime.broadcastByPrefix('user:', 'config.updated', { updatedAt: updated.updatedAt });
    return updated;
  }

  async searchUsers(query: string, limit = 50): Promise<UserListItem[]> {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    return this.repo.searchUsers(query, safeLimit);
  }

  parseTemplateKey(rawKey: string): EmailTemplateKey {
    const parsed = EmailTemplateKeySchema.safeParse(rawKey);
    if (!parsed.success) {
      throw badRequest('INVALID_TEMPLATE_KEY', `Unknown email template key "${rawKey}"`);
    }
    return parsed.data;
  }

  parseLocale(rawLocale: string | undefined): string {
    const value = rawLocale ?? 'en';
    if (!/^[a-z]{2}(-[a-z0-9]{2,4})?$/i.test(value)) {
      throw badRequest('INVALID_LOCALE', 'Invalid locale parameter');
    }
    return value.toLowerCase();
  }

  async listEmailTemplates(rawLocale?: string): Promise<EmailTemplateDto[]> {
    const locale = this.parseLocale(rawLocale);
    const rows = await this.repo.listEmailTemplatesByLocale(locale);
    const byKey = new Map<EmailTemplateKey, EmailTemplate>();
    for (const row of rows) {
      const apiKey = PRISMA_TO_EMAIL_TEMPLATE_KEY[row.key];
      if (apiKey) {
        byKey.set(apiKey, row);
      }
    }

    return EMAIL_TEMPLATE_KEYS.map((key) =>
      toEmailTemplateDto(key, locale, byKey.get(key) ?? null),
    );
  }

  async getEmailTemplate(rawKey: string, rawLocale: string): Promise<EmailTemplateDto> {
    const key = this.parseTemplateKey(rawKey);
    const locale = this.parseLocale(rawLocale);
    const row = await this.repo.findEmailTemplate(key, locale);
    return toEmailTemplateDto(key, locale, row);
  }

  async updateEmailTemplate(
    rawKey: string,
    rawLocale: string,
    input: UpdateEmailTemplateInput,
    adminUserId: string,
  ): Promise<EmailTemplateDto> {
    const key = this.parseTemplateKey(rawKey);
    const locale = this.parseLocale(rawLocale);

    // Strictly validate Handlebars & MJML compilation before persisting
    const sampleVars = getSampleEmailVariables(this.env.APP_ORIGIN);
    await renderEmailTemplate(input.subject, input.bodyMjml, sampleVars, { strict: true });

    const saved = await this.repo.upsertEmailTemplate(
      key,
      locale,
      input.subject,
      input.bodyMjml,
      adminUserId,
    );
    return toEmailTemplateDto(key, locale, saved);
  }

  async resetEmailTemplate(
    rawKey: string,
    rawLocale: string,
    adminUserId: string,
  ): Promise<EmailTemplateDto> {
    const key = this.parseTemplateKey(rawKey);
    const locale = this.parseLocale(rawLocale);
    const def = DEFAULT_EMAIL_TEMPLATES[key];
    const saved = await this.repo.upsertEmailTemplate(
      key,
      locale,
      def.subject,
      def.bodyMjml,
      adminUserId,
    );
    return toEmailTemplateDto(key, locale, saved);
  }

  async previewEmailTemplate(
    rawKey: string,
    rawLocale: string,
    user?: User | null,
  ): Promise<EmailTemplatePreview> {
    const key = this.parseTemplateKey(rawKey);
    const locale = this.parseLocale(rawLocale);
    const displayName = user
      ? `${user.firstName} ${user.lastName}`.trim() || user.id
      : 'Alex Delegate';
    const sampleVars = getSampleEmailVariables(this.env.APP_ORIGIN, displayName);
    const rendered = await this.mail.renderTemplate(key, locale, sampleVars);
    return {
      subject: rendered.subject,
      html: rendered.html,
    };
  }

  async sendTestEmail(
    rawKey: string,
    rawLocale: string,
    adminUser: User,
    recipientOverride?: string,
  ): Promise<{ sentTo: string; messageId: string }> {
    const key = this.parseTemplateKey(rawKey);
    const locale = this.parseLocale(rawLocale);
    const recipient = (recipientOverride ?? adminUser.email).trim();
    if (!recipient) {
      throw badRequest(
        'ADMIN_EMAIL_MISSING',
        'No recipient email address is configured on your account',
      );
    }
    const displayName = `${adminUser.firstName} ${adminUser.lastName}`.trim() || adminUser.id;
    const sampleVars = getSampleEmailVariables(this.env.APP_ORIGIN, displayName);
    return this.mail.sendTemplatedEmail({
      to: recipient,
      templateKey: key,
      locale,
      variables: sampleVars,
    });
  }
}
