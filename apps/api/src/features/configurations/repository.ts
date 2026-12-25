import {
  EMAIL_TEMPLATE_KEY_TO_PRISMA,
  type EmailTemplateKey,
  type UpdateConfigurationInput,
  type UserListItem,
} from '@ga-app/shared';
import {
  buildDefaultAppConfigurationRow,
  ensureAppConfiguration,
} from '../../core/db/app-configuration.js';
import { ensureUserStubs, FORMER_MEMBER_ID } from '../../core/db/users.js';
import { findTeamAdministrators } from '../../core/permissions/index.js';
import type {
  AppConfiguration,
  EmailTemplate,
  PrismaClient,
  EmailTemplateKey as PrismaEmailTemplateKeyEnum,
} from '../../generated/prisma/client.js';

export interface RoleLists {
  administrators: string[];
  dashboardManagers: string[];
  opportunitiesManagers: string[];
  bannedUsers: string[];
}

export class ConfigurationsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getOrCreateConfiguration(): Promise<AppConfiguration> {
    return ensureAppConfiguration(this.prisma);
  }

  async getRoleLists(): Promise<RoleLists> {
    const flaggedUsers = await this.prisma.user.findMany({
      where: {
        OR: [
          { isAdmin: true },
          { isDashboardManager: true },
          { isOpportunitiesManager: true },
          { isBanned: true },
        ],
      },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        isAdmin: true,
        isDashboardManager: true,
        isOpportunitiesManager: true,
        isBanned: true,
      },
    });

    const administrators: string[] = [];
    const dashboardManagers: string[] = [];
    const opportunitiesManagers: string[] = [];
    const bannedUsers: string[] = [];

    for (const u of flaggedUsers) {
      if (u.isAdmin) administrators.push(u.id);
      if (u.isDashboardManager) dashboardManagers.push(u.id);
      if (u.isOpportunitiesManager) opportunitiesManagers.push(u.id);
      if (u.isBanned) bannedUsers.push(u.id);
    }

    return { administrators, dashboardManagers, opportunitiesManagers, bannedUsers };
  }

  /** Administrators as members of the GA Chairing Team, who are not in the list by name. */
  getTeamAdministrators(): Promise<string[]> {
    return findTeamAdministrators(this.prisma);
  }

  async verifyImageMediaExists(mediaId: string): Promise<boolean> {
    const row = await this.prisma.mediaFile.findFirst({
      where: { id: mediaId, kind: 'IMAGE' },
      select: { id: true },
    });
    return row !== null;
  }

  async updateConfigurationAndRoles(
    input: UpdateConfigurationInput,
    roles: RoleLists,
  ): Promise<AppConfiguration> {
    const allAssignedUserIds = Array.from(
      new Set([
        ...roles.administrators,
        ...roles.dashboardManagers,
        ...roles.opportunitiesManagers,
        ...roles.bannedUsers,
      ]),
    );

    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      // 0. Ensure singleton AppConfiguration (id = 1) exists and serialize concurrent writes via FOR UPDATE
      await tx.appConfiguration.createMany({
        data: [buildDefaultAppConfigurationRow()],
        skipDuplicates: true,
      });
      await tx.$queryRaw`SELECT id FROM app_configurations WHERE id = 1 FOR UPDATE`;

      // 1. Pre-create stub user rows atomically for any assigned ESN username who has not logged in yet
      await ensureUserStubs(tx, allAssignedUserIds);

      // 2. Sync all 4 global boolean flags atomically
      await tx.user.updateMany({
        where: { isAdmin: true, id: { notIn: roles.administrators } },
        data: { isAdmin: false },
      });
      await tx.user.updateMany({
        where: { id: { in: roles.administrators } },
        data: { isAdmin: true },
      });

      await tx.user.updateMany({
        where: { isDashboardManager: true, id: { notIn: roles.dashboardManagers } },
        data: { isDashboardManager: false },
      });
      if (roles.dashboardManagers.length > 0) {
        await tx.user.updateMany({
          where: { id: { in: roles.dashboardManagers } },
          data: { isDashboardManager: true },
        });
      }

      await tx.user.updateMany({
        where: { isOpportunitiesManager: true, id: { notIn: roles.opportunitiesManagers } },
        data: { isOpportunitiesManager: false },
      });
      if (roles.opportunitiesManagers.length > 0) {
        await tx.user.updateMany({
          where: { id: { in: roles.opportunitiesManagers } },
          data: { isOpportunitiesManager: true },
        });
      }

      await tx.user.updateMany({
        where: { isBanned: true, id: { notIn: roles.bannedUsers } },
        data: { isBanned: false, bannedAt: null },
      });
      if (roles.bannedUsers.length > 0) {
        await tx.user.updateMany({
          where: { id: { in: roles.bannedUsers }, isBanned: false },
          data: { isBanned: true, bannedAt: now },
        });
      }

      // 3. Update locked singleton AppConfiguration (id = 1)
      return tx.appConfiguration.update({
        where: { id: 1 },
        data: {
          appTitle: input.appTitle,
          appSubtitle: input.appSubtitle,
          supportEmail: input.supportEmail,
          appLogoMediaId: input.appLogoMediaId,
          appLogoDarkMediaId: input.appLogoDarkMediaId,
          timezone: input.timezone,
          usersOriginDisplay: input.usersOriginDisplay,
          hideQATopics: input.hideQATopics,
          hideOpportunities: input.hideOpportunities,
          hideVoting: input.hideVoting,
          hideAgenda: input.hideAgenda,
          hideProposals: input.hideProposals,
          hideBadges: input.hideBadges,
          hidePush: input.hidePush,
          enabledLanguages: input.enabledLanguages,
          defaultLanguage: input.defaultLanguage,
          votingEntityLabel: input.votingEntityLabel,
          allowedCountries: input.allowedCountries,
          allowedSections: input.allowedSections,
          openLoginConfirmed: input.openLoginConfirmed,
          gaCtAreAdministrators: input.gaCtAreAdministrators,
          roleMapping: input.roleMapping,
          votingRules: input.votingRules,
          gaRules: input.gaRules,
          privacyPolicyUrl: input.privacyPolicyUrl,
          legalEntityName: input.legalEntityName,
          personalDataRetentionMonths: input.personalDataRetentionMonths,
          voterAddressMonths: input.voterAddressMonths,
          statisticsSmallestGroup: input.statisticsSmallestGroup,
          unusedAccountMonths: input.unusedAccountMonths,
          activityLogMonths: input.activityLogMonths,
        },
      });
    });
  }

  async searchUsers(query: string, limit: number): Promise<UserListItem[]> {
    const trimmed = query.trim();
    return this.prisma.user.findMany({
      where: {
        id: { not: FORMER_MEMBER_ID },
        ...(trimmed && {
          OR: [
            { id: { contains: trimmed, mode: 'insensitive' } },
            { email: { contains: trimmed, mode: 'insensitive' } },
            { firstName: { contains: trimmed, mode: 'insensitive' } },
            { lastName: { contains: trimmed, mode: 'insensitive' } },
            { section: { contains: trimmed, mode: 'insensitive' } },
            { country: { contains: trimmed, mode: 'insensitive' } },
          ],
        }),
      },
      orderBy: [{ isAdmin: 'desc' }, { id: 'asc' }],
      take: limit,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        country: true,
        section: true,
        isAdmin: true,
        isDashboardManager: true,
        isOpportunitiesManager: true,
        isBanned: true,
      },
    });
  }

  async listEmailTemplatesByLocale(locale: string): Promise<EmailTemplate[]> {
    return this.prisma.emailTemplate.findMany({
      where: { locale },
      orderBy: { key: 'asc' },
    });
  }

  async findEmailTemplate(key: EmailTemplateKey, locale: string): Promise<EmailTemplate | null> {
    const prismaKey = EMAIL_TEMPLATE_KEY_TO_PRISMA[key] as PrismaEmailTemplateKeyEnum;
    return this.prisma.emailTemplate.findUnique({
      where: { key_locale: { key: prismaKey, locale } },
    });
  }

  async upsertEmailTemplate(
    key: EmailTemplateKey,
    locale: string,
    subject: string,
    bodyMjml: string,
    updatedByUserId: string,
  ): Promise<EmailTemplate> {
    const prismaKey = EMAIL_TEMPLATE_KEY_TO_PRISMA[key] as PrismaEmailTemplateKeyEnum;
    return this.prisma.emailTemplate.upsert({
      where: { key_locale: { key: prismaKey, locale } },
      create: {
        key: prismaKey,
        locale,
        subject,
        bodyMjml,
        updatedByUserId,
      },
      update: {
        subject,
        bodyMjml,
        updatedByUserId,
      },
    });
  }
}
