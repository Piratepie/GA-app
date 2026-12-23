import { DEFAULT_VOTING_RULES, ESN_DEFAULT_ROLE_MAP } from '@ga-app/shared';
import type { AppConfiguration, Prisma, PrismaClient } from '../../generated/prisma/client.js';

export function buildDefaultAppConfigurationRow(): Prisma.AppConfigurationCreateManyInput {
  return {
    id: 1,
    appTitle: 'Assembly app',
    appSubtitle: '',
    supportEmail: '',
    timezone: 'Europe/Brussels',
    usersOriginDisplay: 'section',
    hideQATopics: false,
    hideOpportunities: false,
    hideVoting: false,
    hideAgenda: false,
    hideProposals: false,
    hideBadges: false,
    enabledLanguages: ['en'],
    defaultLanguage: 'en',
    votingEntityLabel: 'Section',
    allowedCountries: [],
    allowedSections: [],
    roleMapping: ESN_DEFAULT_ROLE_MAP,
    votingRules: { ...DEFAULT_VOTING_RULES },
    privacyPolicyUrl: '',
    legalEntityName: '',
  };
}

export async function ensureAppConfiguration(
  db: Pick<PrismaClient, 'appConfiguration'>,
): Promise<AppConfiguration> {
  const existing = await db.appConfiguration.findUnique({ where: { id: 1 } });
  if (existing) return existing;

  await db.appConfiguration.createMany({
    data: [buildDefaultAppConfigurationRow()],
    skipDuplicates: true,
  });
  return db.appConfiguration.findUniqueOrThrow({ where: { id: 1 } });
}
