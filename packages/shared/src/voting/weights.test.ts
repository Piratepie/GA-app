import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  MAX_NATIONAL_ORGANISATIONS,
  MAX_SECTIONS_PER_ORGANISATION,
  MAX_TICKET_WEIGHT,
} from '../constants/index.js';
import { votingWeights } from './weights.js';

type Entry = [sectionCount: number, hasVotingRight?: boolean];
const weightsOf = (...entries: Entry[]) =>
  votingWeights(
    entries.map(([sectionCount, hasVotingRight = true]) => ({ sectionCount, hasVotingRight })),
  );

describe('votingWeights', () => {
  it('gives the shares of an example worked out by hand', () => {
    // 3 NOs with 1, 3 and 6 Sections: 1/6 + 1/20, 1/6 + 3/20 and 1/6 + 6/20
    expect(weightsOf([1], [3], [6])).toEqual([13, 19, 28]);
  });

  it('leaves out organisations without the right to vote', () => {
    expect(weightsOf([1], [3], [6], [50, false])).toEqual([13, 19, 28, 0]);
    expect(weightsOf([5, false])).toEqual([0]);
  });

  it('gives everybody one vote when all have as many Sections, or none', () => {
    expect(weightsOf([7], [7], [7])).toEqual([1, 1, 1]);
    expect(weightsOf([0], [0])).toEqual([1, 1]);
  });

  it('is exact and fits in a seat, for every possible list', () => {
    const list = fc.array(fc.nat(MAX_SECTIONS_PER_ORGANISATION), {
      minLength: 1,
      maxLength: MAX_NATIONAL_ORGANISATIONS,
      size: 'max',
    });
    fc.assert(
      fc.property(list, (counts) => {
        const weights = weightsOf(...counts.map((count): Entry => [count]));
        const total = weights.reduce((sum, weight) => sum + BigInt(weight), 0n);
        const n = BigInt(counts.length);
        const s = counts.reduce((sum, count) => sum + BigInt(count), 0n);
        fc.pre(s > 0n);
        for (const [index, weight] of weights.entries()) {
          // weight / total = 1/(2n) + sections/(2s)
          expect(BigInt(weight) * 2n * n * s).toBe(total * (s + BigInt(counts[index] ?? 0) * n));
          expect(weight).toBeLessThanOrEqual(MAX_TICKET_WEIGHT);
        }
      }),
      { numRuns: 50 },
    );
  });
});
