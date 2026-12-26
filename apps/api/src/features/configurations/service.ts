import {
  type AdminConfiguration,
  DEFAULT_VOTING_RULES,
  EMAIL_TEMPLATE_KEYS,
  EMAIL_TEMPLATE_METADATA,
  type EmailTemplateDto,
  type EmailTemplateKey,
  EmailTemplateKeySchema,
  type EmailTemplatePreview,
  PRISMA_TO_EMAIL_TEMPLATE_KEY,
  type PublicConfiguration,
  parseGaRules,
  type UpdateConfigurationInput,
  type UpdateEmailTemplateInput,
  type UserListItem,
  type UsersOriginDisplay,
  type VotingRules,
  VotingRulesSchema,
} from '@ga-app/shared';
import { parseRoleMapping } from '../../core/auth/service.js';
import { iso } from '../../core/dates.js';
import { badRequest } from '../../core/errors.js';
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

function normalizeUserIds(ids: readonly string[]): string[] {
  return Array.from(
    new Set(ids.map((id) => id.trim().toLowerCase()).filter((id) => id.length > 0)),
  ).sort();
}

function normalizeStringList(items: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

function parseVotingRules(raw: unknown): VotingRules {
  const parsed = VotingRulesSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_VOTING_RULES;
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
      votingRules: parseVotingRules(config.votingRules),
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
    const administrators = normalizeUserIds(input.administrators);
    if (administrators.length === 0) {
      throw badRequest(
        'AT_LEAST_ONE_ADMIN_REQUIRED',
        'At least one administrator must remain configured',
      );
    }

    const dashboardManagers = normalizeUserIds(input.dashboardManagers);
    const opportunitiesManagers = normalizeUserIds(input.opportunitiesManagers);
    const bannedUsers = normalizeUserIds(input.bannedUsers);
    const allowedCountries = normalizeStringList(input.allowedCountries);
    const allowedSections = normalizeStringList(input.allowedSections);

    if (input.appLogoMediaId) {
      const exists = await this.repo.verifyImageMediaExists(input.appLogoMediaId);
      if (!exists) {
        throw badRequest('INVALID_LOGO_MEDIA', 'Specified light logo media image does not exist');
      }
    }
    if (input.appLogoDarkMediaId) {
      const exists = await this.repo.verifyImageMediaExists(input.appLogoDarkMediaId);
      if (!exists) {
        throw badRequest('INVALID_LOGO_MEDIA', 'Specified dark logo media image does not exist');
      }
    }

    const normalizedInput: UpdateConfigurationInput = {
      ...input,
      administrators,
      dashboardManagers,
      opportunitiesManagers,
      bannedUsers,
      allowedCountries,
      allowedSections,
    };

    const updated = await this.repo.updateConfigurationAndRoles(normalizedInput, {
      administrators,
      dashboardManagers,
      opportunitiesManagers,
      bannedUsers,
    });

    for (const userId of bannedUsers) this.realtime.evictUser(userId);
    this.realtime.broadcastByPrefix('user:', 'config.updated', {
      updatedAt: updated.updatedAt.toISOString(),
    });

    return {
      ...buildPublicProjection(updated, this.env),
      administrators,
      teamAdministrators: await this.repo.getTeamAdministrators(),
      dashboardManagers,
      opportunitiesManagers,
      bannedUsers,
      allowedCountries: updated.allowedCountries,
      allowedSections: updated.allowedSections,
      openLoginConfirmed: updated.openLoginConfirmed,
      gaCtAreAdministrators: updated.gaCtAreAdministrators,
      roleMapping: parseRoleMapping(updated.roleMapping),
      votingRules: parseVotingRules(updated.votingRules),
      gaRules: parseGaRules(updated.gaRules),
      personalDataRetentionMonths: updated.personalDataRetentionMonths,
      voterAddressMonths: updated.voterAddressMonths,
      personalDataDeletionFrom: iso(updated.personalDataDeletionFrom),
      statisticsSmallestGroup: updated.statisticsSmallestGroup,
      unusedAccountMonths: updated.unusedAccountMonths,
      activityLogMonths: updated.activityLogMonths,
      updatedAt: updated.updatedAt.toISOString(),
    };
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
