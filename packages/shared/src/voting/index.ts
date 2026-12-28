import type { Majority } from '../schemas/majorities.js';

export interface BallotDefinition {
  id: string;
  majority: Majority;
  optionIds: readonly string[];
}

export interface BallotEvaluationResult {
  ballotId: string;
  winnerOptionId: string | null;
  metThreshold: boolean;
  isTie: boolean;
  /** Votes for an option, so without abstentions. */
  validWeight: bigint;
  castWeight: bigint;
  abstainWeight: bigint;
  absentWeight: bigint;
  totalSessionWeight: bigint;
  rawPercentages: Record<string, number>;
  /** Of the votes that this majority is counted over. */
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
  const countedWeight = {
    VOTES_FOR_OPTIONS: optionsSum,
    VOTES_CAST: castWeight,
    ALL_VOTES: castWeight + absentWeight,
  }[ballot.majority.countedOver];

  const rawPercentages: Record<string, number> = {};
  const validPercentages: Record<string, number> = {};

  for (const optionId of uniqueOptionIds) {
    const w = totalsByOptionId[optionId] ?? 0n;
    const safeW = w < 0n ? 0n : w;
    rawPercentages[optionId] = toPercentage(safeW, totalSessionWeight);
    validPercentages[optionId] = toPercentage(safeW, countedWeight);
  }

  const abstainRawPercentage = toPercentage(safeAbstain, totalSessionWeight);
  const absentRawPercentage = toPercentage(absentWeight, totalSessionWeight);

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
      validWeight: optionsSum,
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
  const metThreshold = isEnough(ballot.majority, maxWeight, countedWeight);

  return {
    ballotId: ballot.id,
    winnerOptionId: metThreshold ? candidateId : null,
    metThreshold,
    isTie: false,
    validWeight: optionsSum,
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

/** Compares whole numbers, so a result of exactly two thirds is never rounded up or down. */
function isEnough({ needed, isInclusive }: Majority, weight: bigint, countedWeight: bigint) {
  if (!needed) return true;
  const reached = weight * BigInt(needed.denominator);
  const threshold = countedWeight * BigInt(needed.numerator);
  return isInclusive ? reached >= threshold : reached > threshold;
}
