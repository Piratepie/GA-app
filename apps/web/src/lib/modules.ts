import type { ModuleKey, PublicConfiguration } from '@ga-app/shared';

/** Whether administrators switched this part of the app off. */
export function isModuleHidden(config: PublicConfiguration, moduleKey: ModuleKey): boolean {
  switch (moduleKey) {
    case 'topics':
    case 'live':
      return config.hideQATopics;
    case 'opportunities':
      return config.hideOpportunities;
    case 'voting':
      return config.hideVoting;
    case 'proposals':
      return config.hideProposals;
    case 'agenda':
      return config.hideAgenda;
    case 'badges':
      return config.hideBadges;
    default:
      return false;
  }
}
