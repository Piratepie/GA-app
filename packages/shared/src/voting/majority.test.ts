import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  type CountedOver,
  CountedOverSchema,
  DEFAULT_MAJORITIES,
  findMajority,
  MajoritiesSchema,
  type Majority,
  MajoritySchema,
} from '../schemas/majorities.js';
import { evaluateBallot } from './index.js';

const byDefault = (id: string) => findMajority(DEFAULT_MAJORITIES, id);

function majority(
  comparison: 'more than' | 'at least',
  [numerator, denominator]: [number, number],
  countedOver: CountedOver = 'VOTES_FOR_OPTIONS',
): Majority {
  return {
    id: 'own',
    name: 'Own majority',
    needed: { numerator, denominator },
    isInclusive: comparison === 'at least',
    countedOver,
  };
}

/** The option that wins, where everybody in the list voted unless `allVotes` is larger. */
function winner(
  needed: Majority,
  totals: Record<string, bigint>,
  { abstain = 0n, allVotes }: { abstain?: bigint; allVotes?: bigint } = {},
) {
  const cast = Object.values(totals).reduce((sum, weight) => sum + weight, abstain);
  return evaluateBallot(
    { id: 'ballot', majority: needed, optionIds: Object.keys(totals) },
    totals,
    abstain,
    allVotes ?? cast,
  );
}

describe('evaluateBallot: exact vote maths', () => {
  it('elects nobody at a tie', () => {
    for (const id of ['RELATIVE', 'SIMPLE', 'TWO_THIRDS']) {
      const tie = winner(byDefault(id), { yes: 10n, no: 10n });
      expect(tie).toMatchObject({ winnerOptionId: null, isTie: true, metThreshold: false });
    }
  });

  it('takes the option with the most votes, also below half', () => {
    const totals = { a: 40n, b: 35n, c: 25n };
    expect(winner(byDefault('RELATIVE'), totals).winnerOptionId).toBe('a');
    expect(winner(byDefault('SIMPLE'), totals)).toMatchObject({
      winnerOptionId: null,
      isTie: false,
    });
  });

  it('knows whether exactly the limit is enough', () => {
    const half = { a: 10n, b: 5n, c: 5n };
    expect(winner(majority('more than', [1, 2]), half).winnerOptionId).toBeNull();
    expect(winner(majority('at least', [1, 2]), half).winnerOptionId).toBe('a');

    const twoThirds = { yes: 200_000n, no: 100_000n };
    expect(winner(majority('more than', [2, 3]), twoThirds).winnerOptionId).toBeNull();
    expect(winner(majority('at least', [2, 3]), twoThirds).winnerOptionId).toBe('yes');

    const threeQuarters = { yes: 75n, no: 25n };
    expect(winner(majority('more than', [3, 4]), threeQuarters).winnerOptionId).toBeNull();
    expect(winner(majority('at least', [3, 4]), threeQuarters).winnerOptionId).toBe('yes');
  });

  it('sees a difference of one vote', () => {
    const atLeast = majority('at least', [2, 3]);
    expect(winner(atLeast, { yes: 199_999n, no: 100_001n }).winnerOptionId).toBeNull();
    const moreThan = majority('more than', [2, 3]);
    expect(winner(moreThan, { yes: 200_001n, no: 99_999n }).winnerOptionId).toBe('yes');
  });

  it('needs more than 2/3 by default (ESN Statutes 33.2(c))', () => {
    expect(winner(byDefault('TWO_THIRDS'), { yes: 2n, no: 1n }).winnerOptionId).toBeNull();
    expect(winner(byDefault('TWO_THIRDS'), { yes: 201n, no: 100n }).winnerOptionId).toBe('yes');
  });

  it('counts over the votes that the majority asks for', () => {
    // 6 for, 4 against, 1 abstention and 4 who did not vote.
    const votes = [
      { yes: 6n, no: 4n },
      { abstain: 1n, allVotes: 15n },
    ] as const;
    const overOptions = winner(majority('more than', [1, 2]), ...votes);
    expect(overOptions).toMatchObject({ winnerOptionId: 'yes', validPercentages: { yes: 60 } });

    const overCast = winner(majority('more than', [1, 2], 'VOTES_CAST'), ...votes);
    expect(overCast).toMatchObject({ winnerOptionId: 'yes', validPercentages: { yes: 54.55 } });

    const overAll = winner(majority('more than', [1, 2], 'ALL_VOTES'), ...votes);
    expect(overAll).toMatchObject({ winnerOptionId: null, validPercentages: { yes: 40 } });

    for (const result of [overOptions, overCast, overAll]) {
      expect(result).toMatchObject({ validWeight: 10n, castWeight: 11n, absentWeight: 4n });
    }
  });

  it('can need the votes of everybody', () => {
    const unanimous = majority('at least', [1, 1], 'ALL_VOTES');
    expect(winner(unanimous, { yes: 9n, no: 0n }).winnerOptionId).toBe('yes');
    expect(winner(unanimous, { yes: 9n, no: 0n }, { abstain: 1n }).winnerOptionId).toBeNull();
    expect(winner(unanimous, { yes: 9n, no: 0n }, { allVotes: 10n }).winnerOptionId).toBeNull();
  });

  it('gives no winner and no NaN when everybody abstains', () => {
    for (const countedOver of CountedOverSchema.options) {
      const needed = majority('at least', [1, 2], countedOver);
      const result = winner(needed, { yes: 0n, no: 0n }, { abstain: 50n, allVotes: 100n });
      expect(result).toMatchObject({
        winnerOptionId: null,
        isTie: false,
        validWeight: 0n,
        castWeight: 50n,
        absentWeight: 50n,
        validPercentages: { yes: 0, no: 0 },
        abstainRawPercentage: 50,
        absentRawPercentage: 50,
      });
    }
  });

  it('counts an option that is in the list twice once', () => {
    const result = evaluateBallot(
      { id: 'ballot', majority: byDefault('SIMPLE'), optionIds: ['a', 'a', 'b'] },
      { a: 10n, b: 2n },
      0n,
      12n,
    );
    expect(result).toMatchObject({ validWeight: 12n, isTie: false, winnerOptionId: 'a' });
  });

  it('loses no votes and agrees with the fraction for any numbers', () => {
    const votes = fc.bigInt({ min: 0n, max: 999_999n });
    const majorities = fc.record({
      denominator: fc.integer({ min: 1, max: 100 }),
      numerator: fc.integer({ min: 1, max: 100 }),
      isInclusive: fc.boolean(),
      countedOver: fc.constantFrom(...CountedOverSchema.options),
    });
    fc.assert(
      fc.property(
        fc.array(votes, { minLength: 2, maxLength: 8 }),
        votes,
        votes,
        majorities,
        (weights, abstain, absent, { numerator, denominator, isInclusive, countedOver }) => {
          fc.pre(numerator <= denominator);
          const needed = majority(
            isInclusive ? 'at least' : 'more than',
            [numerator, denominator],
            countedOver,
          );
          const totals = Object.fromEntries(weights.map((weight, i) => [`option ${i}`, weight]));
          const forOptions = weights.reduce((sum, weight) => sum + weight, 0n);
          const allVotes = forOptions + abstain + absent;
          const result = winner(needed, totals, { abstain, allVotes });

          expect(result.validWeight).toBe(forOptions);
          expect(result.castWeight).toBe(forOptions + abstain);
          expect(result.absentWeight).toBe(absent);

          const most = weights.toSorted((a, b) => (a < b ? 1 : -1))[0] ?? 0n;
          const isAlone = most > 0n && weights.filter((weight) => weight === most).length === 1;
          const over = {
            VOTES_FOR_OPTIONS: forOptions,
            VOTES_CAST: forOptions + abstain,
            ALL_VOTES: allVotes,
          }[countedOver];
          const difference = most * BigInt(denominator) - over * BigInt(numerator);
          const isEnough = isInclusive ? difference >= 0n : difference > 0n;
          expect(result.winnerOptionId).toBe(
            isAlone && isEnough ? `option ${weights.indexOf(most)}` : null,
          );
        },
      ),
      { numRuns: 300 },
    );
  });
});

describe('the majorities of an organisation', () => {
  it('refuses a majority that nobody can reach, or that says nothing', () => {
    expect(MajoritySchema.safeParse(majority('at least', [1, 1])).success).toBe(true);
    expect(MajoritySchema.safeParse(majority('more than', [1, 1])).success).toBe(false);
    expect(MajoritySchema.safeParse(majority('more than', [0, 1])).success).toBe(false);
    expect(MajoritySchema.safeParse(majority('at least', [4, 3])).success).toBe(false);
    const mostOfAll = { ...majority('at least', [1, 1], 'ALL_VOTES'), needed: null };
    expect(MajoritySchema.safeParse(mostOfAll).success).toBe(false);
  });

  it('refuses two majorities with one name or one id', () => {
    const own = majority('at least', [3, 4]);
    expect(MajoritiesSchema.safeParse([...DEFAULT_MAJORITIES, own]).success).toBe(true);
    expect(MajoritiesSchema.safeParse([own, { ...own, id: 'other' }]).success).toBe(false);
    expect(MajoritiesSchema.safeParse([own, { ...own, name: 'Other' }]).success).toBe(false);
  });
});
