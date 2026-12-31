import type { VotingTicketDto } from '@ga-app/shared';

/** Who votes with a seat, or null when nobody does or the app does not know the name. */
export const holderName = ({
  holderName: name,
  holderUserId,
  holderEmail,
}: Pick<VotingTicketDto, 'holderName' | 'holderUserId' | 'holderEmail'>): string | null =>
  name || holderUserId || holderEmail;

/** A guest votes with a link, so only a seat of a member can wait for somebody. */
export const lacksHolder = (ticket: Pick<VotingTicketDto, 'blockedBy'>): boolean =>
  ticket.blockedBy === 'NO_VOTER';

/** It missed the roll call that decides who can vote. */
export const isAbsent = (ticket: Pick<VotingTicketDto, 'blockedBy'>): boolean =>
  ticket.blockedBy === 'NOT_PRESENT';

export const SEAT_FILTERS = {
  all: () => true,
  noHolder: lacksHolder,
  notVoted: ({ votedAt, blockedBy }) => !votedAt && !blockedBy,
  absent: isAbsent,
} as const satisfies Record<string, (ticket: VotingTicketDto) => boolean>;
export type SeatFilter = keyof typeof SEAT_FILTERS;

/** Searches in the name of a seat, its code and who votes with it. */
export const matchesSearch = (ticket: VotingTicketDto, search: string): boolean =>
  [ticket.label, ticket.voterIdentifier, ticket.holderUserId, ticket.holderName]
    .join(' ')
    .toLowerCase()
    .includes(search.trim().toLowerCase());

export function shownSeats(
  seats: readonly VotingTicketDto[],
  filter: SeatFilter,
  search: string,
): VotingTicketDto[] {
  return seats.filter((ticket) => SEAT_FILTERS[filter](ticket) && matchesSearch(ticket, search));
}
