import type { VotingResultsDto } from '@ga-app/shared';
import type { VotingSession } from '../../generated/prisma/client.js';
import type { VotingRepository } from './repository.js';
import { computeResults } from './results.js';

/** Does not check who asks, nor whether the results are published. */
export async function loadResults(
  repo: VotingRepository,
  session: VotingSession,
): Promise<VotingResultsDto> {
  const [ballots, votes, ticketTotals] = await Promise.all([
    repo.listBallots(session.id),
    repo.listVotes(session.id),
    repo.ticketTotals(session.id),
  ]);
  const attendance =
    session.type === 'ROLL_CALL'
      ? await repo.listTickets({ sessionId: session.id }).then((tickets) => ({
          present: tickets.filter((t) => t.presentAt).map((t) => t.label),
          absent: tickets.filter((t) => !t.presentAt).map((t) => t.label),
        }))
      : undefined;
  return computeResults({
    session,
    ballots,
    votes,
    ticketTotals,
    ...(attendance ? { attendance } : {}),
  });
}
