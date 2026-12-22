import type { AuthUser, ModuleKey, PublicConfiguration } from '@ga-app/shared';
import {
  Briefcase,
  LayoutDashboard,
  type LucideIcon,
  MessageSquareText,
  Settings,
  UserCircle,
  Vote,
} from 'lucide-react';

export interface NavItem {
  key: ModuleKey;
  path: string;
  labelKey: string;
  /** For the bar on a phone, where six long names do not fit. */
  shortLabelKey?: string;
  icon: LucideIcon;
  isVisible: (config: PublicConfiguration, user: AuthUser) => boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    key: 'dashboard',
    path: '/dashboard',
    labelKey: 'nav.dashboard',
    icon: LayoutDashboard,
    isVisible: () => true,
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
    key: 'profile',
    path: '/profile',
    labelKey: 'nav.profile',
    icon: UserCircle,
    isVisible: () => true,
  },
  {
    key: 'configurations',
    path: '/configurations',
    labelKey: 'nav.configurations',
    shortLabelKey: 'nav.configurationsShort',
    icon: Settings,
    isVisible: (_config, user) => user.isAdmin,
  },
];

export function getVisibleNavItems(config: PublicConfiguration, user: AuthUser): NavItem[] {
  return NAV_ITEMS.filter((item) => item.isVisible(config, user));
}
