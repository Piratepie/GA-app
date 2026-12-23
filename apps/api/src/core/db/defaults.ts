import { BUILT_IN_BADGES, EMAIL_TEMPLATE_KEY_TO_PRISMA, EMAIL_TEMPLATE_KEYS } from '@ga-app/shared';
import type {
  PrismaClient,
  EmailTemplateKey as PrismaEmailTemplateKey,
} from '../../generated/prisma/client.js';
import { DEFAULT_EMAIL_TEMPLATES } from '../mail/default-templates.js';
import { buildDefaultAppConfigurationRow } from './app-configuration.js';

/** Who runs this installation. Left empty, the dashboard asks administrators to fill it in. */
export interface Organisation {
  name: string;
  contactEmail: string;
}

/**
 * Adds what the app cannot work without. Runs at every start, so that a new version can bring new
 * badges or templates. It never overwrites what an administrator changed.
 */
export async function ensureDefaults(
  prisma: PrismaClient,
  organisation: Organisation = { name: '', contactEmail: '' },
): Promise<void> {
  await prisma.appConfiguration.upsert({
    where: { id: 1 },
    update: {},
    create: {
      ...buildDefaultAppConfigurationRow(),
      legalEntityName: organisation.name,
      supportEmail: organisation.contactEmail,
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
