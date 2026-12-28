import {
  EMAIL_TEMPLATE_KEY_TO_PRISMA,
  type EmailTemplateKey,
  type ListChange,
  type Majority,
  type UserListItem,
} from '@ga-app/shared';
import {
  buildDefaultAppConfigurationRow,
  ensureAppConfiguration,
} from '../../core/db/app-configuration.js';
import { ensureUserStubs, FORMER_MEMBER_ID } from '../../core/db/users.js';
import { badRequest } from '../../core/errors.js';
import { findTeamAdministrators } from '../../core/permissions/index.js';
import type {
  AppConfiguration,
  EmailTemplate,
  Prisma,
  PrismaClient,
  EmailTemplateKey as PrismaEmailTemplateKeyEnum,
  User,
} from '../../generated/prisma/client.js';

const PERSON_FLAGS = [
  'isAdmin',
  'isDashboardManager',
  'isOpportunitiesManager',
  'isBanned',
] as const satisfies readonly (keyof User)[];
export type PersonFlag = (typeof PERSON_FLAGS)[number];

export interface RoleLists {
  administrators: string[];
  dashboardManagers: string[];
  opportunitiesManagers: string[];
  bannedUsers: string[];
}

/** Only of votes that are still being prepared: a vote that opened keeps the rules it opened with. */
async function updatePreparedBallots(
  tx: Prisma.TransactionClient,
  majorities: readonly Majority[],
): Promise<void> {
  for (const majority of majorities) {
    await tx.$executeRaw`
      UPDATE voting_ballots AS ballot
      SET majority = ${JSON.stringify(majority)}::jsonb
      FROM voting_sessions AS session
      WHERE session.id = ballot.session_id
        AND session.starts_at IS NULL
        AND NOT session.results_published
        AND ballot.majority->>'id' = ${majority.id}`;
  }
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

  /**
   * Saves everything together or nothing. One change waits for the other, and `settingsFrom` gets
   * the settings as they are at that moment, so that nobody saves over somebody else's change.
   */
  async updateConfiguration(
    people: Record<PersonFlag, ListChange>,
    settingsFrom: (
      current: AppConfiguration,
    ) => Prisma.AppConfigurationUpdateInput & { majorities?: Majority[] },
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.appConfiguration.createMany({
        data: [buildDefaultAppConfigurationRow()],
        skipDuplicates: true,
      });
      await tx.$queryRaw`SELECT id FROM app_configurations WHERE id = 1 FOR UPDATE`;
      const current = await tx.appConfiguration.findUniqueOrThrow({ where: { id: 1 } });

      await ensureUserStubs(
        tx,
        PERSON_FLAGS.flatMap((flag) => people[flag].add),
      );
      for (const flag of PERSON_FLAGS) {
        const { add, remove } = people[flag];
        const isBan = flag === 'isBanned';
        await tx.user.updateMany({
          where: { id: { in: remove }, [flag]: true },
          data: { [flag]: false, ...(isBan && { bannedAt: null }) },
        });
        await tx.user.updateMany({
          where: { id: { in: add }, [flag]: false },
          data: { [flag]: true, ...(isBan && { bannedAt: new Date() }) },
        });
      }
      if ((await tx.user.count({ where: { isAdmin: true } })) === 0) {
        throw badRequest(
          'AT_LEAST_ONE_ADMIN_REQUIRED',
          'At least one administrator must remain configured',
        );
      }

      const settings = settingsFrom(current);
      await tx.appConfiguration.update({ where: { id: 1 }, data: settings });
      if (settings.majorities) await updatePreparedBallots(tx, settings.majorities);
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
