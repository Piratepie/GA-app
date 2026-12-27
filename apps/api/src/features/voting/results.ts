import {
  type BallotResultDto,
  evaluateBallot,
  type VotingResultsDto,
  type VotingRules,
} from '@ga-app/shared';
import type { VotingSession } from '../../generated/prisma/client.js';
import { storedQuorum } from './quorum.js';
import type { BallotRow, OptionTotal, PublicChoice, TicketTotals } from './repository.js';

export interface ResultsInput {
  session: VotingSession;
  rules: VotingRules;
  ballots: readonly BallotRow[];
  totals: readonly OptionTotal[];
  ticketTotals: TicketTotals;
  /** Must be left out for FORM_SECRET sessions. */
  publicChoices?: readonly PublicChoice[];
  attendance?: { present: string[]; absent: string[] };
}

function sumPerOption(choices: readonly PublicChoice[]): Map<string, bigint> {
  const sums = new Map<string, bigint>();
  for (const { optionId, weight } of choices) {
    sums.set(optionId, (sums.get(optionId) ?? 0n) + BigInt(weight));
  }
  return sums;
}

function computeBallot(input: ResultsInput, ballot: BallotRow): BallotResultDto {
  const choices = (input.publicChoices ?? []).filter((choice) => choice.ballotId === ballot.id);
  const isPerSeat = input.session.type === 'IMMEDIATE' && choices.length > 0;
  const showVoters = isPerSeat || input.session.type === 'FORM_PUBLIC';
  const weightOf = isPerSeat
    ? sumPerOption(choices)
    : new Map(
        input.totals
          .filter((total) => total.ballotId === ballot.id)
          .map((total) => [total.optionId, total.totalWeight]),
      );
  const votersOf = (optionId: string) =>
    choices
      .filter((choice) => choice.optionId === optionId)
      .map((choice) => choice.voterLabelSnapshot);

  const options = ballot.options.filter((option) => !option.isAbstain);
  const abstain = ballot.options.find((option) => option.isAbstain);
  const evaluation = evaluateBallot(
    {
      id: ballot.id,
      majorityType: ballot.majorityType,
      optionIds: options.map((option) => option.id),
    },
    Object.fromEntries(options.map((option) => [option.id, weightOf.get(option.id) ?? 0n])),
    abstain ? (weightOf.get(abstain.id) ?? 0n) : 0n,
    BigInt(input.ticketTotals.totalWeight),
    input.rules,
  );

  return {
    ballotId: ballot.id,
    text: ballot.text,
    majorityType: ballot.majorityType,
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
      weight: Number(weightOf.get(option.id) ?? 0n),
      rawPercent: evaluation.rawPercentages[option.id] ?? 0,
      validPercent: evaluation.validPercentages[option.id] ?? 0,
      ...(showVoters ? { voters: votersOf(option.id) } : {}),
    })),
    ...(showVoters && abstain ? { abstainVoters: votersOf(abstain.id) } : {}),
    ...(isPerSeat
      ? {
          seatChoices: Object.fromEntries(
            choices.map((choice) => [
              choice.ticketId,
              choice.optionId === abstain?.id ? null : choice.optionId,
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
    rules: input.rules,
    quorum: storedQuorum(input.session.appliedQuorum),
    ballots,
    ...(input.attendance ? { attendance: input.attendance } : {}),
  };
}
