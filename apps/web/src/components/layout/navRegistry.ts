import type { AuthUser, ModuleKey, Permission, PublicConfiguration } from '@ga-app/shared';
import {
  Briefcase,
  FileText,
  LayoutDashboard,
  ListOrdered,
  type LucideIcon,
  MessageSquareText,
  Settings,
  Vote,
} from 'lucide-react';
import { IS_REHEARSAL } from '@/lib/basePath';

export interface NavItem {
  key: ModuleKey;
  path: string;
  labelKey: string;
  /** For the bar on a phone, where six long names do not fit. */
  shortLabelKey?: string;
  icon: LucideIcon;
  isVisible: (config: PublicConfiguration, user: AuthUser) => boolean;
}

/** Each of these opens a part of the settings; administrators have all of them. */
export const SETTINGS_PERMISSIONS = [
  'emails.manage',
  'categories.manage',
  'badges.manage',
  // One rehearsal cannot start another
  ...(IS_REHEARSAL ? [] : (['rehearsal.manage'] as const)),
] satisfies readonly Permission[];

/** The profile is not here: it has its own link at the top right, on every screen size. */
export const NAV_ITEMS: readonly NavItem[] = [
  {
    key: 'dashboard',
    path: '/dashboard',
    labelKey: 'nav.dashboard',
    shortLabelKey: 'nav.dashboardShort',
    icon: LayoutDashboard,
    isVisible: () => true,
  },
  {
    key: 'agenda',
    path: '/agenda',
    labelKey: 'nav.agenda',
    icon: ListOrdered,
    isVisible: (config) => !config.hideAgenda,
  },
  {
    key: 'proposals',
    path: '/proposals',
    labelKey: 'nav.proposals',
    icon: FileText,
    isVisible: (config) => !config.hideProposals,
  },
  {
    key: 'topics',
    path: '/topics',
    labelKey: 'nav.topics',
    icon: MessageSquareText,
    isVisible: (config) => !config.hideQATopics,
  },
  {
    key: 'opportunities',
    path: '/opportunities',
    labelKey: 'nav.opportunities',
    shortLabelKey: 'nav.opportunitiesShort',
    icon: Briefcase,
    isVisible: (config) => !config.hideOpportunities,
  },
  {
    key: 'voting',
    path: '/voting',
    labelKey: 'nav.voting',
    icon: Vote,
    isVisible: (config) => !config.hideVoting,
  },
  {
    key: 'configurations',
    path: '/configurations',
    labelKey: 'nav.configurations',
    shortLabelKey: 'nav.configurationsShort',
    icon: Settings,
    isVisible: (_config, user) =>
      SETTINGS_PERMISSIONS.some((permission) => user.permissions.includes(permission)),
  },
];

export function getVisibleNavItems(config: PublicConfiguration, user: AuthUser): NavItem[] {
  return NAV_ITEMS.filter((item) => item.isVisible(config, user));
}
