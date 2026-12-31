import type { CalendarItemDto, CalendarLinkType } from '@ga-app/shared';

const LINK_PATHS: Record<CalendarLinkType, string> = {
  OPPORTUNITY: '/opportunities',
  TOPIC: '/topics',
  PROPOSAL: '/proposals',
  VOTE: '/voting',
  COMMUNICATION: '/news',
};

/** The page of what a date is about. */
export const linkPath = ({ type, id }: { type: CalendarLinkType; id: string }) =>
  `${LINK_PATHS[type]}/${id}`;

/** The page of the app with more about an item, or null when there is none. */
export function itemPath(
  item: Pick<CalendarItemDto, 'id' | 'source' | 'eventId' | 'links'>,
  { hideAgenda }: { hideAgenda: boolean },
): string | null {
  switch (item.source) {
    case 'MANUAL':
    case 'GOOGLE':
      return `/calendar/${item.id}`;
    case 'ASSEMBLY':
      return hideAgenda ? null : `/agenda?event=${item.eventId}`;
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
