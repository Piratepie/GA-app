import { ensureDefaults } from '../src/core/db/defaults.js';
import { createPrismaHandle } from '../src/core/db/prisma.js';

/** National boards take part in an assembly; `delegate_nl` and `delegate_it` are from a local section. */
const DEV_SEED_USERS = [
  {
    id: 'admin',
    email: 'admin@esn.org',
    firstName: 'Ada',
    lastName: 'Admin',
    roles: ['international.cnradmin'],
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
    roles: ['international.itcom', 'national.regularboardmember'],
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
  {
    id: 'voter_nl',
    email: 'voter@esn.nl',
    firstName: 'Vera',
    lastName: 'Voter',
    roles: ['national.regularboardmember'],
    sectionCode: 'NL-GRON-ESN',
    section: 'ESN Groningen',
    country: 'Netherlands',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'rep_nl',
    email: 'representative@esn.nl',
    firstName: 'Ruben',
    lastName: 'Representative',
    roles: ['national.regularboardmember'],
    sectionCode: 'NL-MAAS-ESN',
    section: 'ESN Maastricht',
    country: 'Netherlands',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'voter_it',
    email: 'voter@esn.it',
    firstName: 'Vito',
    lastName: 'Voter',
    roles: ['national.regularboardmember'],
    sectionCode: 'IT-BOLO-ESN',
    section: 'ESN Bologna',
    country: 'Italy',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'rep_it',
    email: 'representative@esn.it',
    firstName: 'Ilaria',
    lastName: 'Representative',
    roles: ['national.regularboardmember'],
    sectionCode: 'IT-TORI-ESN',
    section: 'ESN Torino',
    country: 'Italy',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'ga_secretary',
    email: 'secretary@esn.org',
    firstName: 'Gemma',
    lastName: 'Secretary',
    roles: ['international.cnrsecretary'],
    sectionCode: 'BE-BRUS-INT',
    section: 'ESN International',
    country: 'Belgium',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'board_member',
    email: 'board@esn.org',
    firstName: 'Ivo',
    lastName: 'International',
    roles: ['international.president'],
    sectionCode: 'BE-BRUS-INT',
    section: 'ESN International',
    country: 'Belgium',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'proxy_es',
    email: 'proxy@esn.es',
    firstName: 'Paula',
    lastName: 'Proxy',
    roles: ['national.regularboardmember'],
    sectionCode: 'ES-VALE-ESN',
    section: 'ESN Valencia',
    country: 'Spain',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'rep_es',
    email: 'representative@esn.es',
    firstName: 'Sergio',
    lastName: 'Representative',
    roles: ['national.regularboardmember'],
    sectionCode: 'ES-SEVI-ESN',
    section: 'ESN Sevilla',
    country: 'Spain',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'voter_de',
    email: 'voter@esn.de',
    firstName: 'Greta',
    lastName: 'Voter',
    roles: ['national.regularboardmember'],
    sectionCode: 'DE-HAMB-ESN',
    section: 'ESN Hamburg',
    country: 'Germany',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'rep_de',
    email: 'representative@esn.de',
    firstName: 'Dieter',
    lastName: 'Representative',
    roles: ['national.regularboardmember'],
    sectionCode: 'DE-KOLN-ESN',
    section: 'ESN Köln',
    country: 'Germany',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'voter_fr',
    email: 'voter@esn.fr',
    firstName: 'Felix',
    lastName: 'Voter',
    roles: ['national.regularboardmember'],
    sectionCode: 'FR-LYON-ESN',
    section: 'ESN Lyon',
    country: 'France',
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
  },
  {
    id: 'voter_pl',
    email: 'voter@esn.pl',
    firstName: 'Pola',
    lastName: 'Voter',
    roles: ['national.regularboardmember'],
    sectionCode: 'PL-KRAK-ESN',
    section: 'ESN Kraków',
    country: 'Poland',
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
    await ensureDefaults(prisma);

    // Dev seed users + sample event & categories (non-production or SEED_DEV_USERS=true)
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
