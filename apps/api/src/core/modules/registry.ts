import type { ModuleKey } from '@ga-app/shared';
import type { MiddlewareHandler } from 'hono';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { AppEnv } from '../../types.js';
import { notFound } from '../errors.js';

type ConfigHideFlag =
  | 'hideAgenda'
  | 'hideProposals'
  | 'hideQATopics'
  | 'hideOpportunities'
  | 'hideVoting'
  | 'hideBadges';

export const MODULE_TOGGLE_MAP: Record<ModuleKey, ConfigHideFlag | null> = {
  dashboard: null,
  agenda: 'hideAgenda',
  proposals: 'hideProposals',
  topics: 'hideQATopics',
  live: 'hideQATopics',
  opportunities: 'hideOpportunities',
  voting: 'hideVoting',
  badges: 'hideBadges',
  profile: null,
  configurations: null,
};

export async function isModuleEnabled(
  prisma: PrismaClient,
  moduleKey: ModuleKey,
): Promise<boolean> {
  const flag = MODULE_TOGGLE_MAP[moduleKey];
  if (!flag) return true;

  const config = await prisma.appConfiguration.findUnique({
    where: { id: 1 },
    select: {
      hideAgenda: true,
      hideProposals: true,
      hideQATopics: true,
      hideOpportunities: true,
      hideVoting: true,
      hideBadges: true,
    },
  });
  return !config?.[flag];
}

export async function assertModuleEnabled(
  prisma: PrismaClient,
  moduleKey: ModuleKey,
): Promise<void> {
  if (!(await isModuleEnabled(prisma, moduleKey))) {
    throw notFound('MODULE_DISABLED', `Module "${moduleKey}" is currently disabled`);
  }
}

export function requireModuleEnabled(moduleKey: ModuleKey): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    await assertModuleEnabled(c.get('deps').prisma, moduleKey);
    await next();
  };
}
