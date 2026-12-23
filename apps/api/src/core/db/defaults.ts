import {
  BUILT_IN_BADGES,
  DEFAULT_VOTING_RULES,
  EMAIL_TEMPLATE_KEY_TO_PRISMA,
  EMAIL_TEMPLATE_KEYS,
  ESN_DEFAULT_ROLE_MAP,
} from '@ga-app/shared';
import type {
  PrismaClient,
  EmailTemplateKey as PrismaEmailTemplateKey,
} from '../../generated/prisma/client.js';
import { DEFAULT_EMAIL_TEMPLATES } from '../mail/default-templates.js';

/**
 * Adds what the app cannot work without. Runs at every start, so that a new version can bring new
 * badges or templates. It never overwrites what an administrator changed.
 */
export async function ensureDefaults(prisma: PrismaClient): Promise<void> {
  // Default AppConfiguration (id = 1)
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
      legalEntityName: 'Erasmus Student Network',
    },
  });

  // The built-in badges. What administrators chose for the goals stays.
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

  // Default English MJML email templates
  for (const key of EMAIL_TEMPLATE_KEYS) {
    const tpl = DEFAULT_EMAIL_TEMPLATES[key];
    const prismaKey = EMAIL_TEMPLATE_KEY_TO_PRISMA[key] as PrismaEmailTemplateKey;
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
}
