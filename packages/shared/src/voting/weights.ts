import type { Fraction } from '../schemas/fraction.js';
import type { VotingWeightRow } from '../schemas/voting-weights.js';

export interface WeightInput {
  code: string;
  name: string;
  sectionCount: number;
  hasVotingRight: boolean;
}

const greatestCommonDivisor = (a: number, b: number): number =>
  b === 0 ? a : greatestCommonDivisor(b, a % b);

/**
 * One part of all votes is shared equally among the organisations with the right to vote, and the
 * rest by their number of Sections. Both parts are half in Statutes 38.2, 1/1 gives everybody the
 * same weight, and 0/1 makes the number of Sections the weight.
 *
 * With the part p/q, N organisations and S Sections in total, one with s Sections has
 * p/(qN) + (q-p)s/(qS) of the votes. That times qNS is the whole number pS + (q-p)Ns, so nothing
 * has to be rounded. The numbers are then divided by what they have in common. Without any Section
 * there is nothing to share the rest by, and every weight is 0.
 */
export function calculateVotingWeights(
  organisations: readonly WeightInput[],
  equalShare: Fraction,
): { rows: VotingWeightRow[]; totalWeight: number } {
  const voters = organisations.filter((row) => row.hasVotingRight);
  const sections = voters.reduce((sum, row) => sum + row.sectionCount, 0);
  const equalPart = equalShare.numerator;
  const sectionPart = equalShare.denominator - equalPart;
  const rawWeight = (row: WeightInput) => {
    if (!row.hasVotingRight) return 0;
    if (sectionPart === 0) return 1;
    if (sections === 0) return 0;
    return equalPart * sections + sectionPart * voters.length * row.sectionCount;
  };
  const divisor = organisations.map(rawWeight).reduce(greatestCommonDivisor, 0) || 1;
  const rows = organisations.map((row) => ({
    code: row.code,
    name: row.name,
    sectionCount: row.sectionCount,
    hasVotingRight: row.hasVotingRight,
    weight: rawWeight(row) / divisor,
  }));
  return { rows, totalWeight: rows.reduce((sum, row) => sum + row.weight, 0) };
}

/** The weight of a seat in one vote: 0 when the organisation gets no seat. */
export function seatWeight(
  { weight, hasVotingRight }: Pick<VotingWeightRow, 'weight' | 'hasVotingRight'>,
  isWeighted: boolean,
): number {
  if (isWeighted) return weight;
  // Not from the weight: with 0/1, an organisation without Sections has weight 0 and may vote here.
  return hasVotingRight ? 1 : 0;
}
