import type { SeatListDto, VotingSessionDto } from '@ga-app/shared';

/** Who may vote in this vote: the list of its event, or its own copy from the moment it opened. */
export const votersOf = (session: VotingSessionDto): SeatListDto => ({
  id: session.eventId ?? session.id,
  name: session.name,
  isOfEvent: session.eventId !== null,
  isWeighted: session.isWeighted,
  seats: session.tickets,
});

/** Where the voters of an event are, for all its votes and roll calls together. */
export const votersPath = (eventId: string) =>
  `/voting/voters?${new URLSearchParams({ event: eventId })}`;
