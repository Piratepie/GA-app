import { type DecisionBallotDto, type DecisionKind, lacksQuorum } from '@ga-app/shared';
import type { Prisma, PrismaClient, VotingBallot } from '../../generated/prisma/client.js';
import { computeResults } from './results.js';

export interface VoteDecision {
  id: string;
  name: string;
  assembly: string | null;
  heldAt: Date;
  /** Statutes 33.6: without a quorum the assembly cannot take decisions. */
  isWithoutQuorum: boolean;
  ballots: Array<{
    kind: DecisionKind;
    isIncluded: boolean;
    result: DecisionBallotDto;
  }>;
}

/** Only what every member can look up already. A roll call decides nothing. */
const ON_RECORD = (now: Date) =>
  ({
    resultsPublished: true,
    publishedSince: { lte: now },
    type: { not: 'ROLL_CALL' },
  }) satisfies Prisma.VotingSessionWhereInput;

/**
 * Every published vote of every assembly, archived ones included. It takes a fixed number of
 * queries, however many votes there are, and leaves out who voted what.
 */
export async function listVoteDecisions(prisma: PrismaClient): Promise<VoteDecision[]> {
  const where = ON_RECORD(new Date());
  const [sessions, seats] = await Promise.all([
    prisma.votingSession.findMany({
      where,
      include: {
        event: { select: { name: true } },
        votes: { select: { ballotId: true, choice: true, weight: true } },
        ballots: { orderBy: { sortOrder: 'asc' } },
      },
    }),
    prisma.votingTicket.groupBy({
      by: ['sessionId'],
      where: { session: where },
      _sum: { weight: true },
    }),
  ]);
  const totalWeights = new Map(seats.map((seat) => [seat.sessionId, seat._sum.weight ?? 0]));

  return sessions.map((session) => {
    const { ballots, quorum } = computeResults({
      session,
      ballots: session.ballots,
      votes: session.votes.map((vote) => ({ ...vote, ticket: null })),
      // Of these, only the total is used for the result of a ballot.
      ticketTotals: {
        totalWeight: totalWeights.get(session.id) ?? 0,
        votedWeight: 0,
        presentWeight: 0,
      },
    });
    const rows = new Map(session.ballots.map((ballot) => [ballot.id, ballot]));
    return {
      id: session.id,
      name: session.name,
      assembly: session.event?.name ?? null,
      heldAt: session.startsAt ?? session.publishedAt ?? session.createdAt,
      isWithoutQuorum: lacksQuorum(quorum),
      ballots: ballots.map((result) => ({
        ...registerFieldsOf(rows.get(result.ballotId)),
        result: withoutVoters(result),
      })),
    };
  });
}

const registerFieldsOf = (ballot: VotingBallot | undefined) => ({
  kind: ballot?.decisionKind ?? 'OTHER',
  isIncluded: ballot?.inRegister ?? true,
});

function withoutVoters({
  abstainVoters: _voters,
  seatChoices: _choices,
  options,
  ...ballot
}: ReturnType<typeof computeResults>['ballots'][number]): DecisionBallotDto {
  return { ...ballot, options: options.map(({ voters: _, ...option }) => option) };
}
