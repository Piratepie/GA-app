import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  MAX_NATIONAL_ORGANISATIONS,
  MAX_SECTIONS_PER_ORGANISATION,
  MAX_TICKET_WEIGHT,
} from '../constants/index.js';
import { DEFAULT_GA_RULES } from '../schemas/ga-rules.js';
import { calculateVotingWeights } from './weights.js';

const HALF = DEFAULT_GA_RULES.equalVoteShare;

const organisations = (list: [sectionCount: number, hasVotingRight?: boolean][]) =>
  list.map(([sectionCount, hasVotingRight = true], index) => ({
    code: `N${index}`,
    name: `Country ${index}`,
    sectionCount,
    hasVotingRight,
  }));

describe('calculateVotingWeights', () => {
  it('gives the shares of an example worked out by hand', () => {
    // 3 NOs with 1, 3 and 6 Sections: 1/6 + 1/20, 1/6 + 3/20 and 1/6 + 6/20
    const { rows, totalWeight } = calculateVotingWeights(organisations([[1], [3], [6]]), HALF);
    expect(rows.map((row) => row.weight)).toEqual([13, 19, 28]);
    expect(totalWeight).toBe(60);
  });

  it('leaves out the Sections of organisations without the right to vote', () => {
    const { rows } = calculateVotingWeights(organisations([[1], [3], [6], [50, false]]), HALF);
    expect(rows.map((row) => row.weight)).toEqual([13, 19, 28, 0]);
  });

  it('gives everybody one vote when all have as many Sections', () => {
    const { rows } = calculateVotingWeights(organisations([[7], [7], [7]]), HALF);
    expect(rows.map((row) => row.weight)).toEqual([1, 1, 1]);
  });

  it('gives nobody a weight when there is nothing to divide', () => {
    expect(calculateVotingWeights([], HALF).totalWeight).toBe(0);
    expect(calculateVotingWeights(organisations([[0], [0]]), HALF).totalWeight).toBe(0);
    expect(calculateVotingWeights(organisations([[5, false]]), HALF).totalWeight).toBe(0);
  });

  it('follows the part that is shared equally', () => {
    const weightsWith = (numerator: number, denominator: number) =>
      calculateVotingWeights(organisations([[1], [3], [6]]), { numerator, denominator }).rows.map(
        (row) => row.weight,
      );
    // 1/4 equally and 3/4 by Sections: 1/12 + 3/40, 1/12 + 9/40 and 1/12 + 18/40, all times 120
    expect(weightsWith(1, 4)).toEqual([19, 37, 64]);
    expect(weightsWith(2, 4)).toEqual([13, 19, 28]);
    expect(weightsWith(1, 1)).toEqual([1, 1, 1]);
    expect(weightsWith(0, 1)).toEqual([1, 3, 6]);
  });

  it('needs no Sections when everybody has the same weight', () => {
    const { rows } = calculateVotingWeights(organisations([[0], [5], [9, false]]), {
      numerator: 1,
      denominator: 1,
    });
    expect(rows.map((row) => row.weight)).toEqual([1, 1, 0]);
  });

  it('is exact for every part, also when the weights do not fit in a seat', () => {
    const entry = fc.tuple(fc.nat(MAX_SECTIONS_PER_ORGANISATION), fc.boolean());
    const part = fc
      .tuple(fc.nat(100), fc.integer({ min: 1, max: 100 }))
      .map(([a, b]) => ({ numerator: Math.min(a, b), denominator: b }));
    fc.assert(
      fc.property(fc.array(entry, { maxLength: 30 }), part, (entries, share) => {
        const { rows, totalWeight } = calculateVotingWeights(organisations(entries), share);
        const voters = rows.filter((row) => row.hasVotingRight);
        const n = BigInt(voters.length);
        const s = voters.reduce((sum, row) => sum + BigInt(row.sectionCount), 0n);
        fc.pre(s > 0n);
        const p = BigInt(share.numerator);
        const q = BigInt(share.denominator);
        for (const row of voters) {
          // weight / total = p/(qn) + (q-p) * sections/(qs)
          expect(BigInt(row.weight) * q * n * s).toBe(
            BigInt(totalWeight) * (p * s + (q - p) * n * BigInt(row.sectionCount)),
          );
        }
      }),
    );
  });

  it('is exact and fits in a seat, for every possible list', () => {
    const list = fc.array(fc.tuple(fc.nat(MAX_SECTIONS_PER_ORGANISATION), fc.boolean()), {
      maxLength: MAX_NATIONAL_ORGANISATIONS,
      size: 'max',
    });
    fc.assert(
      fc.property(list, (entries) => {
        const { rows, totalWeight } = calculateVotingWeights(organisations(entries), HALF);
        const voters = rows.filter((row) => row.hasVotingRight);
        const n = BigInt(voters.length);
        const s = voters.reduce((sum, row) => sum + BigInt(row.sectionCount), 0n);
        fc.pre(s > 0n);
        for (const row of voters) {
          // weight / total = 1/(2n) + sections/(2s)
          expect(BigInt(row.weight) * 2n * n * s).toBe(
            BigInt(totalWeight) * (s + BigInt(row.sectionCount) * n),
          );
          expect(row.weight).toBeGreaterThan(0);
          expect(row.weight).toBeLessThanOrEqual(MAX_TICKET_WEIGHT);
        }
      }),
      { numRuns: 50 },
    );
  });
});
