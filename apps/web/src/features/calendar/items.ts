import type {
  CalendarEntryType,
  CalendarItemDto,
  CalendarLinkType,
  PublicConfiguration,
} from '@ga-app/shared';
import type { TFunction } from 'i18next';
import { CalendarDays, Hourglass, ListTodo, type LucideIcon } from 'lucide-react';

export const TYPE_ICONS: Record<CalendarEntryType, LucideIcon> = {
  EVENT: CalendarDays,
  DEADLINE: Hourglass,
  TASK: ListTodo,
};

/** The look of each type, for labels and for the small marks on a phone. The icon says it too. */
export const TYPE_STYLES: Record<CalendarEntryType, string> = {
  EVENT: 'border-primary bg-primary text-primary-foreground',
  DEADLINE: 'border-[#d4620d] bg-[#f47b20] text-slate-900',
  TASK: 'border-input-border bg-background text-foreground',
};

/** What comes from Google is lighter, so that the dates of the assembly itself stand out. */
const GOOGLE_STYLES: Record<CalendarEntryType, string> = {
  EVENT: 'border-primary bg-background text-foreground',
  DEADLINE: 'border-[#d4620d] bg-background text-foreground',
  TASK: 'border-input-border bg-background text-foreground',
};

export const itemStyle = ({ source, type }: CalendarItemDto): string =>
  (source === 'GOOGLE' ? GOOGLE_STYLES : TYPE_STYLES)[type];

const LINK_PATHS: Record<CalendarLinkType, string> = {
  OPPORTUNITY: '/opportunities',
  TOPIC: '/topics',
  PROPOSAL: '/proposals',
  VOTE: '/voting',
  COMMUNICATION: '/news',
};

export const linkPath = ({ type, id }: { type: CalendarLinkType; id: string }) =>
  `${LINK_PATHS[type]}/${id}`;

/** Automatic items get their name here, so that it can be translated. */
export function itemTitle(item: CalendarItemDto, t: TFunction): string {
  if (item.source === 'MANUAL') return item.name;
  if (item.source === 'GOOGLE') return item.name || t('calendar.google.noTitle');
  const count = item.links.length || 1;
  return t(`calendar.automatic.${item.source}`, { name: item.name, count });
}

/** The page with more about an item, or null when there is none. */
export function itemPath(item: CalendarItemDto, config: PublicConfiguration): string | null {
  switch (item.source) {
    case 'MANUAL':
    case 'GOOGLE':
      return `/calendar/${item.id}`;
    case 'ASSEMBLY':
      return config.hideAgenda ? null : `/agenda?event=${item.eventId}`;
    case 'PROPOSALS_BOARD':
    case 'PROPOSALS_GENERAL':
    case 'PROPOSALS_AMENDMENT':
      return `/proposals?event=${item.eventId}`;
    case 'OPPORTUNITY':
    case 'OPPORTUNITY_OPENS':
    case 'TOPIC':
    case 'TOPIC_OPENS':
    case 'LIVE_TOPIC':
    case 'VOTE_OPENS': {
      const [link, ...others] = item.links;
      if (!link) return null;
      return others.length > 0 ? LINK_PATHS[link.type] : linkPath(link);
    }
  }
}
