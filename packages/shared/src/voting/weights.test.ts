import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  MAX_NATIONAL_ORGANISATIONS,
  MAX_SECTIONS_PER_ORGANISATION,
  MAX_TICKET_WEIGHT,
} from '../constants/index.js';
import { calculateVotingWeights } from './weights.js';

const organisations = (list: [sectionCount: number, hasVotingRight?: boolean][]) =>
  list.map(([sectionCount, hasVotingRight = true], index) => ({
    code: `N${index}`,
    name: `Country ${index}`,
    sectionCount,
    hasVotingRight,
  }));

describe('calculateVotingWeights (Statutes 38.2)', () => {
  it('gives the shares of an example worked out by hand', () => {
    // 3 NOs with 1, 3 and 6 Sections: 1/6 + 1/20, 1/6 + 3/20 and 1/6 + 6/20
    const { rows, totalWeight } = calculateVotingWeights(organisations([[1], [3], [6]]));
    expect(rows.map((row) => row.weight)).toEqual([13, 19, 28]);
    expect(totalWeight).toBe(60);
  });

  it('leaves out the Sections of organisations without the right to vote', () => {
    const { rows } = calculateVotingWeights(organisations([[1], [3], [6], [50, false]]));
    expect(rows.map((row) => row.weight)).toEqual([13, 19, 28, 0]);
  });

  it('gives everybody one vote when all have as many Sections', () => {
    const { rows } = calculateVotingWeights(organisations([[7], [7], [7]]));
    expect(rows.map((row) => row.weight)).toEqual([1, 1, 1]);
  });

  it('gives nobody a weight when there is nothing to divide', () => {
    expect(calculateVotingWeights([]).totalWeight).toBe(0);
    expect(calculateVotingWeights(organisations([[0], [0]])).totalWeight).toBe(0);
    expect(calculateVotingWeights(organisations([[5, false]])).totalWeight).toBe(0);
  });

  it('is exact and fits in a seat, for every possible list', () => {
    const list = fc.array(fc.tuple(fc.nat(MAX_SECTIONS_PER_ORGANISATION), fc.boolean()), {
      maxLength: MAX_NATIONAL_ORGANISATIONS,
      size: 'max',
    });
    fc.assert(
      fc.property(list, (entries) => {
        const { rows, totalWeight } = calculateVotingWeights(organisations(entries));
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
