import type { VotingTicketDto } from '@ga-app/shared';

/** Who votes with a seat, or null when nobody does or the app does not know the name. */
export const holderName = ({
  holderName: name,
  holderUserId,
  holderEmail,
}: Pick<VotingTicketDto, 'holderName' | 'holderUserId' | 'holderEmail'>): string | null =>
  name || holderUserId || holderEmail;

/** A guest votes with a link, so only a seat of a member can wait for somebody. */
export const lacksHolder = (ticket: VotingTicketDto): boolean =>
  !ticket.isGuest && !ticket.holderUserId && !ticket.holderEmail;

export const SEAT_FILTERS = {
  all: () => true,
  noHolder: lacksHolder,
  notVoted: ({ votedAt }) => !votedAt,
} as const satisfies Record<string, (ticket: VotingTicketDto) => boolean>;
export type SeatFilter = keyof typeof SEAT_FILTERS;

/** The seats that match a filter and a search in their name, their code and who votes. */
export function shownSeats(
  seats: readonly VotingTicketDto[],
  filter: SeatFilter,
  search: string,
): VotingTicketDto[] {
  const query = search.trim().toLowerCase();
  return seats.filter(
    (ticket) =>
      SEAT_FILTERS[filter](ticket) &&
      [ticket.label, ticket.voterIdentifier, ticket.holderUserId, ticket.holderName]
        .join(' ')
        .toLowerCase()
        .includes(query),
  );
}
