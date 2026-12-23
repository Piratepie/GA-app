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
 * Statutes 38.2: half of all votes is shared equally among the organisations with the right to
 * vote, and the other half by their number of Sections. With N organisations and S Sections in
 * total, one with s Sections has 1/(2N) + s/(2S) of the votes.
 *
 * That times 2NS is the whole number S + N*s, so nothing has to be rounded. The numbers are then
 * divided by what they have in common. Without any Section there is nothing to share half of the
 * votes by, and every weight is 0.
 */
export function calculateVotingWeights(organisations: readonly WeightInput[]): {
  rows: VotingWeightRow[];
  totalWeight: number;
} {
  const voters = organisations.filter((row) => row.hasVotingRight);
  const sections = voters.reduce((sum, row) => sum + row.sectionCount, 0);
  const rawWeight = (row: WeightInput) =>
    row.hasVotingRight && sections > 0 ? sections + voters.length * row.sectionCount : 0;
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
