import { DEFAULT_VOTING_RULES, type VotingRules } from '../constants/index.js';
import type { MajorityType } from '../schemas/voting.js';

export interface BallotDefinition {
  id: string;
  majorityType: MajorityType;
  optionIds: readonly string[];
}

export interface BallotEvaluationResult {
  ballotId: string;
  winnerOptionId: string | null;
  metThreshold: boolean;
  isTie: boolean;
  validWeight: bigint;
  castWeight: bigint;
  abstainWeight: bigint;
  absentWeight: bigint;
  totalSessionWeight: bigint;
  rawPercentages: Record<string, number>;
  validPercentages: Record<string, number>;
  abstainRawPercentage: number;
  absentRawPercentage: number;
}

/** With two decimals, for showing only. A majority is never decided with it. */
export function toPercentage(numerator: bigint, denominator: bigint): number {
  if (denominator <= 0n || numerator <= 0n) return 0;
  // Round half-up to 2 decimal places using integer arithmetic: (num * 10000 + denom/2) / denom
  const scaled = (numerator * 10_000n + denominator / 2n) / denominator;
  return Number(scaled) / 100;
}

/**
 * Pure exact-fraction BigInt statutory voting evaluator.
 * Threshold comparisons NEVER use floating-point numbers.
 */
export function evaluateBallot(
  ballot: BallotDefinition,
  totalsByOptionId: Readonly<Record<string, bigint>>,
  abstainWeight: bigint,
  totalSessionWeight: bigint,
  rules: VotingRules = DEFAULT_VOTING_RULES,
): BallotEvaluationResult {
  const uniqueOptionIds = Array.from(new Set(ballot.optionIds));
  const safeAbstain = abstainWeight < 0n ? 0n : abstainWeight;
  let optionsSum = 0n;
  for (const optionId of uniqueOptionIds) {
    const w = totalsByOptionId[optionId] ?? 0n;
    optionsSum += w < 0n ? 0n : w;
  }

  const castWeight = optionsSum + safeAbstain;
  const absentWeight = totalSessionWeight > castWeight ? totalSessionWeight - castWeight : 0n;
  const validWeight = rules.excludeAbstentions ? optionsSum : castWeight;

  const rawPercentages: Record<string, number> = {};
  const validPercentages: Record<string, number> = {};

  for (const optionId of uniqueOptionIds) {
    const w = totalsByOptionId[optionId] ?? 0n;
    const safeW = w < 0n ? 0n : w;
    rawPercentages[optionId] = toPercentage(safeW, totalSessionWeight);
    validPercentages[optionId] = toPercentage(safeW, validWeight);
  }

  const abstainRawPercentage = toPercentage(safeAbstain, totalSessionWeight);
  const absentRawPercentage = toPercentage(absentWeight, totalSessionWeight);

  if (validWeight === 0n || uniqueOptionIds.length === 0) {
    return {
      ballotId: ballot.id,
      winnerOptionId: null,
      metThreshold: false,
      isTie: false,
      validWeight,
      castWeight,
      abstainWeight: safeAbstain,
      absentWeight,
      totalSessionWeight,
      rawPercentages,
      validPercentages,
      abstainRawPercentage,
      absentRawPercentage,
    };
  }

  let maxWeight = -1n;
  let topOptionIds: string[] = [];
  for (const optionId of uniqueOptionIds) {
    const w = totalsByOptionId[optionId] ?? 0n;
    const safeW = w < 0n ? 0n : w;
    if (safeW > maxWeight) {
      maxWeight = safeW;
      topOptionIds = [optionId];
    } else if (safeW === maxWeight) {
      topOptionIds.push(optionId);
    }
  }

  const isTie = topOptionIds.length > 1 && maxWeight > 0n;
  if (maxWeight <= 0n || topOptionIds.length !== 1) {
    return {
      ballotId: ballot.id,
      winnerOptionId: null,
      metThreshold: false,
      isTie,
      validWeight,
      castWeight,
      abstainWeight: safeAbstain,
      absentWeight,
      totalSessionWeight,
      rawPercentages,
      validPercentages,
      abstainRawPercentage,
      absentRawPercentage,
    };
  }

  const candidateId = topOptionIds[0] ?? null;
  let metThreshold = false;

  switch (ballot.majorityType) {
    case 'RELATIVE':
      metThreshold = maxWeight > 0n;
      break;
    case 'SIMPLE':
      metThreshold = rules.simpleStrict
        ? 2n * maxWeight > validWeight
        : 2n * maxWeight >= validWeight;
      break;
    case 'TWO_THIRDS':
      metThreshold = rules.twoThirdsInclusive
        ? 3n * maxWeight >= 2n * validWeight
        : 3n * maxWeight > 2n * validWeight;
      break;
  }

  return {
    ballotId: ballot.id,
    winnerOptionId: metThreshold ? candidateId : null,
    metThreshold,
    isTie: false,
    validWeight,
    castWeight,
    abstainWeight: safeAbstain,
    absentWeight,
    totalSessionWeight,
    rawPercentages,
    validPercentages,
    abstainRawPercentage,
    absentRawPercentage,
  };
}
