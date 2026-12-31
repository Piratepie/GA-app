import type { VotingResultsDto, VotingSessionType } from '@ga-app/shared';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { holderName, isVisibleToMembers } from './mappers.js';
import { VotingRepository } from './repository.js';
import { loadResults } from './results-loader.js';

export interface VoteRecord {
  id: string;
  name: string;
  type: VotingSessionType;
  /** Members can see that this vote exists. */
  isVisible: boolean;
  /** Null until the results are published. */
  results: VotingResultsDto | null;
  /** Only for a published roll call. */
  seats: Array<{ label: string; holder: string | null; weight: number; isPresent: boolean }>;
}

/** What other features may know about the votes of an event, in the order they were held. */
export async function listVoteRecords(
  prisma: PrismaClient,
  eventId: string,
): Promise<VoteRecord[]> {
  const repo = new VotingRepository(prisma);
  const now = new Date();
  const heldAt = (session: { startsAt: Date | null; publishedAt: Date | null; createdAt: Date }) =>
    (session.startsAt ?? session.publishedAt ?? session.createdAt).getTime();
  const sessions = (await repo.listSessions({ eventId })).sort((a, b) => heldAt(a) - heldAt(b));

  const records: VoteRecord[] = [];
  // One by one: a big assembly has dozens of votes, and the app stays responsive for the others.
  for (const session of sessions) {
    const isRollCall = session.type === 'ROLL_CALL' && session.resultsPublished;
    records.push({
      id: session.id,
      name: session.name,
      type: session.type,
      isVisible: isVisibleToMembers(session, now),
      results: session.resultsPublished ? await loadResults(repo, session) : null,
      seats: (isRollCall ? await repo.listTickets({ sessionId: session.id }) : []).map(
        (ticket) => ({
          label: ticket.label,
          holder: holderName(ticket),
          weight: ticket.weight,
          isPresent: ticket.presentAt !== null,
        }),
      ),
    });
  }
  return records;
}
