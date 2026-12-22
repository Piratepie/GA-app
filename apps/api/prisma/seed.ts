import {
  BUILT_IN_BADGES,
  DEFAULT_VOTING_RULES,
  EMAIL_TEMPLATE_KEY_TO_PRISMA,
  EMAIL_TEMPLATE_KEYS,
  ESN_DEFAULT_ROLE_MAP,
} from '@ga-app/shared';
import { createPrismaHandle } from '../src/core/db/prisma.js';
import { DEFAULT_EMAIL_TEMPLATES } from '../src/core/mail/default-templates.js';
import type { EmailTemplateKey as PrismaEmailTemplateKeyEnum } from '../src/generated/prisma/client.js';

const DEV_SEED_USERS = [
  {
    id: 'admin',
    email: 'admin@esn.org',
    firstName: 'Ada',
    lastName: 'Admin',
    roles: ['international.president', 'international.cnradmin'],
    sectionCode: 'BE-BRUS-INT',
    section: 'ESN International',
    country: 'Belgium',
    isAdmin: true,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'dashboard_mgr',
    email: 'dashboard@esn.nl',
    firstName: 'Daan',
    lastName: 'Dashboard',
    roles: ['national.regularboardmember'],
    sectionCode: 'NL-AMST-ESN',
    section: 'ESN Amsterdam',
    country: 'Netherlands',
    isAdmin: false,
    isDashboardManager: true,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'opp_mgr',
    email: 'opportunities@esn.it',
    firstName: 'Olivia',
    lastName: 'Opportunities',
    roles: ['international.officestaff'],
    sectionCode: 'IT-MILA-ESN',
    section: 'ESN Milano',
    country: 'Italy',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: true,
    isBanned: false,
  },
  {
    id: 'scrutineer',
    email: 'scrutineer@esn.nl',
    firstName: 'Sam',
    lastName: 'Scrutineer',
    roles: ['international.cnrsecretary', 'national.regularboardmember'],
    sectionCode: 'NL-UTRE-ESN',
    section: 'ESN Utrecht',
    country: 'Netherlands',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'delegate_nl',
    email: 'delegate.nl@esn.nl',
    firstName: 'Nora',
    lastName: 'Delegate',
    roles: ['local.regularboardmember'],
    sectionCode: 'NL-LEID-ESN',
    section: 'ESN Leiden',
    country: 'Netherlands',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'delegate_it',
    email: 'delegate.it@esn.it',
    firstName: 'Marco',
    lastName: 'Delegate',
    roles: ['local.regularboardmember'],
    sectionCode: 'IT-ROMA-ESN',
    section: 'ESN Roma',
    country: 'Italy',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'banned_user',
    email: 'banned@esn.es',
    firstName: 'Bram',
    lastName: 'Banned',
    roles: ['local.member'],
    sectionCode: 'ES-MADR-ESN',
    section: 'ESN Madrid',
    country: 'Spain',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: true,
  },
  {
    id: 'restricted_user',
    email: 'restricted@esn.de',
    firstName: 'Rolf',
    lastName: 'Restricted',
    roles: ['local.regularboardmember'],
    sectionCode: 'DE-BERL-ESN',
    section: 'ESN Berlin',
    country: 'Germany',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
] as const;

export async function runSeed(databaseUrl: string): Promise<void> {
  const handle = createPrismaHandle(databaseUrl);
  const { prisma } = handle;

  try {
    // 1. Default AppConfiguration (id = 1)
    await prisma.appConfiguration.upsert({
      where: { id: 1 },
      update: {},
      create: {
        id: 1,
        appTitle: 'Assembly app',
        appSubtitle: 'ESN General Assembly Platform',
        supportEmail: 'support@esn.org',
        timezone: 'Europe/Brussels',
        usersOriginDisplay: 'section',
        hideQATopics: false,
        hideOpportunities: false,
        hideVoting: false,
        hideBadges: false,
        enabledLanguages: ['en'],
        defaultLanguage: 'en',
        votingEntityLabel: 'Section',
        allowedCountries: [],
        allowedSections: [],
        roleMapping: ESN_DEFAULT_ROLE_MAP,
        votingRules: { ...DEFAULT_VOTING_RULES },
        privacyPolicyUrl: '',
        legalEntityName: 'Erasmus Student Network',
      },
    });

    // 2. All 19 built-in badges
    for (const badge of BUILT_IN_BADGES) {
      await prisma.badge.upsert({
        where: { id: badge.id },
        update: {
          isBuiltIn: true,
          name: badge.name,
          description: badge.description,
          imageUrl: `/badges/${badge.id}.svg`,
        },
        create: {
          id: badge.id,
          isBuiltIn: true,
          name: badge.name,
          description: badge.description,
          imageUrl: `/badges/${badge.id}.svg`,
        },
      });
    }

    // 3. All 8 default English MJML email templates
    for (const key of EMAIL_TEMPLATE_KEYS) {
      const tpl = DEFAULT_EMAIL_TEMPLATES[key];
      const prismaKey = EMAIL_TEMPLATE_KEY_TO_PRISMA[key] as PrismaEmailTemplateKeyEnum;
      await prisma.emailTemplate.upsert({
        where: { key_locale: { key: prismaKey, locale: 'en' } },
        update: {},
        create: {
          key: prismaKey,
          locale: 'en',
          subject: tpl.subject,
          bodyMjml: tpl.bodyMjml,
        },
      });
    }

    // 4. Dev seed users + sample event & categories (non-production or SEED_DEV_USERS=true)
    const shouldSeedDev =
      process.env.NODE_ENV !== 'production' || process.env.SEED_DEV_USERS === 'true';

    if (shouldSeedDev) {
      for (const u of DEV_SEED_USERS) {
        await prisma.user.upsert({
          where: { id: u.id },
          update: {
            email: u.email,
            firstName: u.firstName,
            lastName: u.lastName,
            roles: [...u.roles],
            sectionCode: u.sectionCode,
            section: u.section,
            country: u.country,
          },
          create: {
            id: u.id,
            email: u.email,
            firstName: u.firstName,
            lastName: u.lastName,
            roles: [...u.roles],
            sectionCode: u.sectionCode,
            section: u.section,
            country: u.country,
            isAdmin: u.isAdmin,
            isDashboardManager: u.isDashboardManager,
            isOpportunitiesManager: u.isOpportunitiesManager,
            isBanned: u.isBanned,
            bannedAt: u.isBanned ? new Date() : null,
          },
        });
      }

      const existingEvent = await prisma.gaEvent.findFirst({
        where: { name: 'Spring General Assembly 2026' },
      });
      if (!existingEvent) {
        await prisma.gaEvent.create({
          data: { name: 'Spring General Assembly 2026' },
        });
      }

      const sampleCategories = [
        { name: 'Governance', color: 'ESNcyan' as const },
        { name: 'Strategy', color: 'ESNorange' as const },
      ];
      for (const cat of sampleCategories) {
        const existingCat = await prisma.category.findFirst({ where: { name: cat.name } });
        if (!existingCat) {
          await prisma.category.create({ data: cat });
        }
      }
    }
  } finally {
    await handle.disconnect();
  }
}

const isDirectExecution =
  process.argv[1] && (process.argv[1].endsWith('seed.ts') || process.argv[1].endsWith('seed.js'));

if (isDirectExecution) {
  const databaseUrl =
    process.env.DATABASE_URL ?? 'postgresql://assembly:assembly@localhost:5432/assembly';
  runSeed(databaseUrl)
    .then(() => {
      console.log('Seed completed cleanly.');
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
