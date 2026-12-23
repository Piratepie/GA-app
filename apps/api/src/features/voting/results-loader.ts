import type { VotingResultsDto } from '@ga-app/shared';
import type { VotingSession } from '../../generated/prisma/client.js';
import { resolveRules } from './mappers.js';
import type { VotingRepository } from './repository.js';
import { computeResults } from './results.js';

/** Does not check who asks, nor whether the results are published. */
export async function loadResults(
  repo: VotingRepository,
  session: VotingSession,
): Promise<VotingResultsDto> {
  const [defaults, ballots, totals, ticketTotals] = await Promise.all([
    repo.getDefaults(),
    repo.listBallots(session.id),
    repo.listTotals(session.id),
    repo.ticketTotals(session.id),
  ]);
  const attendance =
    session.type === 'ROLL_CALL'
      ? await repo.listTickets(session.id).then((tickets) => ({
          present: tickets.filter((t) => t.presentAt).map((t) => t.label),
          absent: tickets.filter((t) => !t.presentAt).map((t) => t.label),
        }))
      : undefined;
  return computeResults({
    session,
    rules: resolveRules(session, defaults?.votingRules),
    ballots,
    totals,
    ticketTotals,
    ...(session.type === 'FORM_PUBLIC' || session.type === 'IMMEDIATE'
      ? { publicChoices: await repo.listPublicChoices(session.id) }
      : {}),
    ...(attendance ? { attendance } : {}),
  });
}
