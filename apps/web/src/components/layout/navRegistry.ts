import type { AuthUser, ModuleKey, Permission, PublicConfiguration } from '@ga-app/shared';
import {
  BarChart3,
  Briefcase,
  CalendarDays,
  ExternalLink,
  FileText,
  Gavel,
  LayoutDashboard,
  ListOrdered,
  type LucideIcon,
  MessageSquareText,
  Newspaper,
  Radio,
  Scale,
  Settings,
  Vote,
} from 'lucide-react';
import { IS_REHEARSAL } from '@/lib/basePath';

export interface NavItem {
  key: ModuleKey | 'now' | 'news' | 'calendar' | 'links' | 'legal' | 'decisions' | 'statistics';
  path: string;
  labelKey: string;
  /** For the bar on a phone, where long names do not fit. */
  shortLabelKey?: string;
  icon: LucideIcon;
  /** Low numbers get a place in the bar first; the rest is under "More". */
  priority: number;
  isVisible: (config: PublicConfiguration, user: AuthUser) => boolean;
}

/** Each of these opens a part of the settings; administrators have all of them. */
export const SETTINGS_PERMISSIONS = [
  'emails.manage',
  'categories.manage',
  'organisations.manage',
  'badges.manage',
  'activity.view',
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
    priority: 1,
    isVisible: () => true,
  },
  {
    key: 'now',
    path: '/now',
    labelKey: 'nav.now',
    icon: Radio,
    priority: 2,
    isVisible: (config) => !config.hideAgenda,
  },
  {
    key: 'news',
    path: '/news',
    labelKey: 'nav.news',
    icon: Newspaper,
    priority: 8,
    isVisible: () => true,
  },
  {
    key: 'calendar',
    path: '/calendar',
    labelKey: 'nav.calendar',
    icon: CalendarDays,
    priority: 7,
    isVisible: () => true,
  },
  {
    key: 'agenda',
    path: '/agenda',
    labelKey: 'nav.agenda',
    icon: ListOrdered,
    priority: 3,
    isVisible: (config) => !config.hideAgenda,
  },
  {
    key: 'proposals',
    path: '/proposals',
    labelKey: 'nav.proposals',
    icon: FileText,
    priority: 9,
    isVisible: (config) => !config.hideProposals,
  },
  {
    key: 'topics',
    path: '/topics',
    labelKey: 'nav.topics',
    icon: MessageSquareText,
    priority: 4,
    isVisible: (config) => !config.hideQATopics,
  },
  {
    key: 'opportunities',
    path: '/opportunities',
    labelKey: 'nav.opportunities',
    shortLabelKey: 'nav.opportunitiesShort',
    icon: Briefcase,
    priority: 6,
    isVisible: (config) => !config.hideOpportunities,
  },
  {
    key: 'voting',
    path: '/voting',
    labelKey: 'nav.voting',
    icon: Vote,
    priority: 5,
    isVisible: (config) => !config.hideVoting,
  },
  {
    key: 'decisions',
    path: '/decisions',
    labelKey: 'nav.decisions',
    icon: Gavel,
    priority: 10,
    isVisible: () => true,
  },
  {
    key: 'links',
    path: '/links',
    labelKey: 'nav.links',
    shortLabelKey: 'nav.linksShort',
    icon: ExternalLink,
    priority: 11,
    isVisible: () => true,
  },
  {
    key: 'legal',
    path: '/legal',
    labelKey: 'nav.legal',
    shortLabelKey: 'nav.legalShort',
    icon: Scale,
    priority: 12,
    isVisible: () => true,
  },
  {
    key: 'statistics',
    path: '/statistics',
    labelKey: 'nav.statistics',
    icon: BarChart3,
    priority: 12,
    isVisible: (_config, user) => user.permissions.includes('statistics.view'),
  },
  {
    key: 'configurations',
    path: '/configurations',
    labelKey: 'nav.configurations',
    shortLabelKey: 'nav.configurationsShort',
    icon: Settings,
    priority: 12,
    isVisible: (_config, user) =>
      SETTINGS_PERMISSIONS.some((permission) => user.permissions.includes(permission)),
  },
];

export function getVisibleNavItems(config: PublicConfiguration, user: AuthUser): NavItem[] {
  return NAV_ITEMS.filter((item) => item.isVisible(config, user));
}

/** How many places the bar has, "More" included. */
export const PHONE_PLACES = 7;
export const LAPTOP_PLACES = 7;
/** What one place needs, in the size of the text that somebody chose. */
const PHONE_PLACE_REM = 3.2;

/** Fewer places on a narrow phone or with large text, so that nothing falls off the bar. */
export function phonePlaces(screenWidth: number, textSize: number): number {
  const fitting = Math.floor(screenWidth / (PHONE_PLACE_REM * textSize));
  return Math.max(2, Math.min(PHONE_PLACES, fitting));
}

/**
 * Divides the menu into what is always in sight and what is under "More". Both parts keep the order
 * of the menu. A menu that fits has no "More".
 */
export function splitNavItems(
  items: readonly NavItem[],
  places: number,
): { bar: NavItem[]; more: NavItem[] } {
  if (items.length <= places) return { bar: [...items], more: [] };
  const first = new Set([...items].sort((a, b) => a.priority - b.priority).slice(0, places - 1));
  return {
    bar: items.filter((item) => first.has(item)),
    more: items.filter((item) => !first.has(item)),
  };
}
