import type { DecisionBallotDto, DecisionKind } from '@ga-app/shared';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { resolveRules } from './mappers.js';
import type { BallotRow, PublicChoice } from './repository.js';
import { computeResults } from './results.js';

export interface VoteDecision {
  id: string;
  name: string;
  assembly: string | null;
  heldAt: Date;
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
  const [config, sessions, seats, choices] = await Promise.all([
    prisma.appConfiguration.findUnique({ where: { id: 1 }, select: { votingRules: true } }),
    prisma.votingSession.findMany({
      where,
      include: {
        event: { select: { name: true } },
        results: true,
        ballots: {
          orderBy: { sortOrder: 'asc' },
          include: { options: { orderBy: { sortOrder: 'asc' } } },
        },
      },
    }),
    prisma.votingTicket.groupBy({
      by: ['sessionId'],
      where: { session: where },
      _sum: { weight: true },
    }),
    // A show of hands that was written down per seat has no other totals.
    prisma.votingPublicChoice.findMany({
      where: { session: { AND: [where, { type: 'IMMEDIATE' }] } },
      select: {
        sessionId: true,
        ballotId: true,
        optionId: true,
        ticketId: true,
        voterLabelSnapshot: true,
        ticket: { select: { weight: true } },
      },
    }),
  ]);
  const totalWeights = new Map(seats.map((seat) => [seat.sessionId, seat._sum.weight ?? 0]));
  const choicesOf = Map.groupBy(choices, (choice) => choice.sessionId);

  return sessions.flatMap((session) => {
    const publicChoices = (choicesOf.get(session.id) ?? []).map(
      ({ ticket, ...choice }): PublicChoice => ({ ...choice, weight: ticket.weight }),
    );
    const { ballots, quorum } = computeResults({
      session,
      rules: resolveRules(session, config?.votingRules),
      ballots: session.ballots,
      totals: session.results,
      publicChoices,
      // Of these, only the total is used for the result of a ballot.
      ticketTotals: {
        totalWeight: totalWeights.get(session.id) ?? 0,
        votedWeight: 0,
        presentWeight: 0,
        remaining: 0,
      },
    });
    // Statutes 33.6, 70.3, 73.2: a body without quorum cannot take a valid decision.
    if (quorum && !quorum.isMet) return [];
    const rows = new Map(session.ballots.map((ballot) => [ballot.id, ballot]));
    return [
      {
        id: session.id,
        name: session.name,
        assembly: session.event?.name ?? null,
        heldAt: session.startsAt ?? session.publishedAt ?? session.createdAt,
        ballots: ballots.map((result) => ({
          ...registerFieldsOf(rows.get(result.ballotId)),
          result: withoutVoters(result),
        })),
      },
    ];
  });
}

const registerFieldsOf = (ballot: BallotRow | undefined) => ({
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
