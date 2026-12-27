import type { VotingSessionDto } from '@ga-app/shared';

/** How many seats have voted. Only right for somebody who gets every seat, so who manages the vote. */
export function countTurnout({ tickets }: Pick<VotingSessionDto, 'tickets'>) {
  return {
    voted: tickets.filter((ticket) => ticket.votedAt).length,
    total: tickets.length,
  };
}
