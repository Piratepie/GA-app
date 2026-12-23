import type { ModuleKey } from '@ga-app/shared';
import type { MiddlewareHandler } from 'hono';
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

export function requireModuleEnabled(moduleKey: ModuleKey): MiddlewareHandler<AppEnv> {
  const flag = MODULE_TOGGLE_MAP[moduleKey];
  return async (c, next) => {
    if (!flag) {
      await next();
      return;
    }

    const prisma = c.get('deps').prisma;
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

    if (config?.[flag]) {
      throw notFound('MODULE_DISABLED', `Module "${moduleKey}" is currently disabled`);
    }

    await next();
  };
}
