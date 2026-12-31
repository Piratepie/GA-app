export interface WeightInput {
  sectionCount: number;
  hasVotingRight: boolean;
}

const greatestCommonDivisor = (a: number, b: number): number =>
  b === 0 ? a : greatestCommonDivisor(b, a % b);

/**
 * The weight of each organisation, in the same order. Half of all votes is shared equally among
 * those with the right to vote, and the other half by their number of Sections.
 *
 * With N organisations and S Sections in total, one with s Sections has 1/2N + s/2S of the votes.
 * That times 2NS is the whole number S + Ns, so nothing has to be rounded. The numbers are then
 * divided by what they have in common. Without any Section everybody has the same weight.
 */
export function votingWeights(organisations: readonly WeightInput[]): number[] {
  const voters = organisations.filter((row) => row.hasVotingRight);
  const sections = voters.reduce((sum, row) => sum + row.sectionCount, 0);
  const weights = organisations.map(({ hasVotingRight, sectionCount }) => {
    if (!hasVotingRight) return 0;
    return sections === 0 ? 1 : sections + voters.length * sectionCount;
  });
  const divisor = weights.reduce(greatestCommonDivisor, 0) || 1;
  return weights.map((weight) => weight / divisor);
}
