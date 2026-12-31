import {
  type BallotResultDto,
  evaluateBallot,
  MajoritySchema,
  type VotingResultsDto,
} from '@ga-app/shared';
import type { VotingBallot, VotingSession } from '../../generated/prisma/client.js';
import { optionIdOf } from './mappers.js';
import { storedQuorum } from './quorum.js';
import type { TicketTotals, VoteRow } from './repository.js';

export interface ResultsInput {
  session: VotingSession;
  ballots: readonly VotingBallot[];
  /** Of a secret vote there are only totals. */
  votes: readonly VoteRow[];
  ticketTotals: TicketTotals;
  attendance?: { present: string[]; absent: string[] };
}

function computeBallot(input: ResultsInput, ballot: VotingBallot): BallotResultDto {
  const votes = input.votes.filter((vote) => vote.ballotId === ballot.id);
  const perSeat = votes.flatMap(({ choice, ticket }) => (ticket ? [{ choice, ...ticket }] : []));
  const isPerSeat = input.session.type === 'IMMEDIATE' && perSeat.length > 0;
  const showVoters = isPerSeat || input.session.type === 'FORM_PUBLIC';
  const weightOf = (choice: number | null) =>
    votes.filter((vote) => vote.choice === choice).reduce((sum, vote) => sum + vote.weight, 0n);
  const votersOf = (choice: number | null) =>
    perSeat.filter((vote) => vote.choice === choice).map((vote) => vote.label);

  const options = ballot.options.map((label, choice) => ({
    id: optionIdOf(ballot.id, choice),
    label,
    choice,
    weight: weightOf(choice),
  }));
  const majority = MajoritySchema.parse(ballot.majority);
  const evaluation = evaluateBallot(
    { id: ballot.id, majority, optionIds: options.map((option) => option.id) },
    Object.fromEntries(options.map((option) => [option.id, option.weight])),
    weightOf(null),
    BigInt(input.ticketTotals.totalWeight),
  );

  return {
    ballotId: ballot.id,
    text: ballot.text,
    majority,
    isApproval: ballot.isApproval,
    castWeight: Number(evaluation.castWeight),
    validWeight: Number(evaluation.validWeight),
    abstainWeight: Number(evaluation.abstainWeight),
    absentWeight: Number(evaluation.absentWeight),
    winnerOptionId: evaluation.winnerOptionId,
    metThreshold: evaluation.metThreshold,
    isTie: evaluation.isTie,
    options: options.map((option) => ({
      optionId: option.id,
      label: option.label,
      weight: Number(option.weight),
      rawPercent: evaluation.rawPercentages[option.id] ?? 0,
      validPercent: evaluation.validPercentages[option.id] ?? 0,
      ...(showVoters ? { voters: votersOf(option.choice) } : {}),
    })),
    ...(showVoters ? { abstainVoters: votersOf(null) } : {}),
    ...(isPerSeat
      ? {
          seatChoices: Object.fromEntries(
            perSeat.map(({ id, choice }) => [
              id,
              choice === null ? null : optionIdOf(ballot.id, choice),
            ]),
          ),
        }
      : {}),
  };
}

function castWeightOf(input: ResultsInput, ballots: readonly BallotResultDto[]): number {
  switch (input.session.type) {
    case 'ROLL_CALL':
      return input.ticketTotals.presentWeight;
    case 'IMMEDIATE':
      return Math.max(
        input.ticketTotals.presentWeight,
        ...ballots.map((ballot) => ballot.castWeight),
      );
    default:
      return input.ticketTotals.votedWeight;
  }
}

export function computeResults(input: ResultsInput): VotingResultsDto {
  const ballots = input.ballots.map((ballot) => computeBallot(input, ballot));
  const castWeight = castWeightOf(input, ballots);
  return {
    sessionId: input.session.id,
    type: input.session.type,
    isWeighted: input.session.isWeighted,
    resultsPublished: input.session.resultsPublished,
    totalSessionWeight: input.ticketTotals.totalWeight,
    castWeight,
    absentWeight: input.ticketTotals.totalWeight - castWeight,
    quorum: storedQuorum(input.session.appliedQuorum),
    ballots,
    ...(input.attendance ? { attendance: input.attendance } : {}),
  };
}
