import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DEFAULT_VOTING_RULES, type VotingRules } from '../constants/index.js';
import { evaluateBallot } from './index.js';

describe('evaluateBallot — exact-fraction BigInt statutory math (Invariant #5)', () => {
  it('handles exact 50% tie on SIMPLE (strict vs non-strict) and RELATIVE', () => {
    const ballot = { id: 'b1', majorityType: 'SIMPLE' as const, optionIds: ['yes', 'no'] };
    const tie = evaluateBallot(ballot, { yes: 10n, no: 10n }, 0n, 20n);
    expect(tie.winnerOptionId).toBeNull();
    expect(tie.isTie).toBe(true);
    expect(tie.metThreshold).toBe(false);

    // 3 options: 10 vs 5 vs 5 -> unique top = 10, valid = 20 -> exactly 50%
    const b3 = { id: 'b2', majorityType: 'SIMPLE' as const, optionIds: ['a', 'b', 'c'] };
    const strict = evaluateBallot(b3, { a: 10n, b: 5n, c: 5n }, 0n, 20n, {
      ...DEFAULT_VOTING_RULES,
      simpleStrict: true,
    });
    expect(strict.winnerOptionId).toBeNull();
    expect(strict.isTie).toBe(false);
    expect(strict.metThreshold).toBe(false);

    const inclusive = evaluateBallot(b3, { a: 10n, b: 5n, c: 5n }, 0n, 20n, {
      ...DEFAULT_VOTING_RULES,
      simpleStrict: false,
    });
    expect(inclusive.winnerOptionId).toBe('a');
    expect(inclusive.metThreshold).toBe(true);
  });

  it('handles exact 2/3 boundary without floating-point drift', () => {
    const ballot = { id: 'b3', majorityType: 'TWO_THIRDS' as const, optionIds: ['yes', 'no'] };
    // Exact 2/3: 200_000 / 300_000
    const exactInclusive = evaluateBallot(ballot, { yes: 200_000n, no: 100_000n }, 0n, 300_000n, {
      ...DEFAULT_VOTING_RULES,
      twoThirdsInclusive: true,
    });
    expect(exactInclusive.winnerOptionId).toBe('yes');
    expect(exactInclusive.metThreshold).toBe(true);

    // 1 vote short of 2/3: 199_999 / 300_000
    const oneShort = evaluateBallot(ballot, { yes: 199_999n, no: 100_001n }, 0n, 300_000n, {
      ...DEFAULT_VOTING_RULES,
      twoThirdsInclusive: true,
    });
    expect(oneShort.winnerOptionId).toBeNull();
    expect(oneShort.metThreshold).toBe(false);

    // Strict > 2/3 rejects exact 2/3
    const exactStrict = evaluateBallot(ballot, { yes: 2n, no: 1n }, 0n, 3n, {
      ...DEFAULT_VOTING_RULES,
      twoThirdsInclusive: false,
    });
    expect(exactStrict.winnerOptionId).toBeNull();
    expect(exactStrict.metThreshold).toBe(false);
  });

  it('rejects exactly 2/3 under the default rules (ESN Statutes 33.2(c))', () => {
    const ballot = { id: 'b3d', majorityType: 'TWO_THIRDS' as const, optionIds: ['yes', 'no'] };
    expect(evaluateBallot(ballot, { yes: 2n, no: 1n }, 0n, 3n).winnerOptionId).toBeNull();
    expect(evaluateBallot(ballot, { yes: 201n, no: 100n }, 0n, 301n).winnerOptionId).toBe('yes');
  });

  it('handles all-abstain (validWeight = 0) with zero NaN', () => {
    const ballot = { id: 'b4', majorityType: 'SIMPLE' as const, optionIds: ['yes', 'no'] };
    const result = evaluateBallot(ballot, { yes: 0n, no: 0n }, 50n, 100n);
    expect(result.validWeight).toBe(0n);
    expect(result.castWeight).toBe(50n);
    expect(result.absentWeight).toBe(50n);
    expect(result.winnerOptionId).toBeNull();
    expect(result.validPercentages.yes).toBe(0);
    expect(result.validPercentages.no).toBe(0);
    expect(result.abstainRawPercentage).toBe(50);
    expect(result.absentRawPercentage).toBe(50);
  });

  it('supports including abstentions in valid denominator when configured', () => {
    const ballot = { id: 'b5', majorityType: 'SIMPLE' as const, optionIds: ['yes', 'no'] };
    // yes=6, no=4, abstain=5 -> excluding abstentions: 6/10 wins; including abstentions: 6/15 loses
    const excl = evaluateBallot(ballot, { yes: 6n, no: 4n }, 5n, 15n, {
      ...DEFAULT_VOTING_RULES,
      excludeAbstentions: true,
    });
    expect(excl.winnerOptionId).toBe('yes');
    expect(excl.validWeight).toBe(10n);

    const incl = evaluateBallot(ballot, { yes: 6n, no: 4n }, 5n, 15n, {
      ...DEFAULT_VOTING_RULES,
      excludeAbstentions: false,
    });
    expect(incl.winnerOptionId).toBeNull();
    expect(incl.validWeight).toBe(15n);
  });

  it('deduplicates duplicate optionIds to prevent double-counting and false ties', () => {
    const ballot = { id: 'b-dup', majorityType: 'SIMPLE' as const, optionIds: ['A', 'A', 'B'] };
    const res = evaluateBallot(ballot, { A: 10n, B: 2n }, 0n, 12n);
    expect(res.validWeight).toBe(12n);
    expect(res.castWeight).toBe(12n);
    expect(res.isTie).toBe(false);
    expect(res.winnerOptionId).toBe('A');
    expect(res.metThreshold).toBe(true);
  });

  it('property test: conservation of weights and exact threshold agreement across arbitrary inputs', () => {
    const rulesArb: fc.Arbitrary<VotingRules> = fc.record({
      excludeAbstentions: fc.boolean(),
      simpleStrict: fc.boolean(),
      twoThirdsInclusive: fc.boolean(),
    });

    fc.assert(
      fc.property(
        fc.constantFrom('RELATIVE' as const, 'SIMPLE' as const, 'TWO_THIRDS' as const),
        fc.array(fc.bigInt({ min: 0n, max: 999_999n }), { minLength: 2, maxLength: 8 }),
        fc.bigInt({ min: 0n, max: 999_999n }),
        fc.bigInt({ min: 0n, max: 999_999n }),
        rulesArb,
        (majorityType, weights, abstainWeight, extraAbsent, rules) => {
          const optionIds = weights.map((_, idx) => `opt_${idx}`);
          const totals: Record<string, bigint> = {};
          let optionsSum = 0n;
          for (let i = 0; i < optionIds.length; i++) {
            const id = optionIds[i];
            const w = weights[i] ?? 0n;
            if (id !== undefined) {
              totals[id] = w;
              optionsSum += w;
            }
          }
          const castWeight = optionsSum + abstainWeight;
          const totalSessionWeight = castWeight + extraAbsent;

          const res = evaluateBallot(
            { id: 'prop', majorityType, optionIds },
            totals,
            abstainWeight,
            totalSessionWeight,
            rules,
          );

          // 1. Exact weight conservation
          expect(res.castWeight).toBe(castWeight);
          expect(res.absentWeight).toBe(extraAbsent);
          expect(res.castWeight + res.absentWeight).toBe(totalSessionWeight);
          expect(res.validWeight).toBe(rules.excludeAbstentions ? optionsSum : castWeight);

          // 2. No NaN percentages and bounded [0, 100]
          for (const id of optionIds) {
            expect(Number.isFinite(res.rawPercentages[id])).toBe(true);
            expect(Number.isFinite(res.validPercentages[id])).toBe(true);
            expect(res.rawPercentages[id]).toBeGreaterThanOrEqual(0);
            expect(res.rawPercentages[id]).toBeLessThanOrEqual(100);
          }

          // 3. Reference exact arithmetic check on winner
          let maxW = 0n;
          for (const w of weights) {
            if (w > maxW) maxW = w;
          }
          const winnersWithMax = weights.filter((w) => w === maxW).length;
          if (res.validWeight === 0n || maxW === 0n || winnersWithMax !== 1) {
            expect(res.winnerOptionId).toBeNull();
          } else {
            const expectedPass =
              majorityType === 'RELATIVE'
                ? maxW > 0n
                : majorityType === 'SIMPLE'
                  ? rules.simpleStrict
                    ? 2n * maxW > res.validWeight
                    : 2n * maxW >= res.validWeight
                  : rules.twoThirdsInclusive
                    ? 3n * maxW >= 2n * res.validWeight
                    : 3n * maxW > 2n * res.validWeight;

            if (expectedPass) {
              const expectedIdx = weights.indexOf(maxW);
              expect(res.winnerOptionId).toBe(`opt_${expectedIdx}`);
              expect(res.metThreshold).toBe(true);
            } else {
              expect(res.winnerOptionId).toBeNull();
              expect(res.metThreshold).toBe(false);
            }
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});
