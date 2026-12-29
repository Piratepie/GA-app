import { z } from 'zod';
import { FractionSchema } from './fraction.js';

/** What a majority is counted over, from the smallest number of votes to the largest. */
export const CountedOverSchema = z.enum([
  /** Without abstentions. */
  'VOTES_FOR_OPTIONS',
  /** With abstentions. */
  'VOTES_CAST',
  /** Of everybody who may vote, so also of those who did not. */
  'ALL_VOTES',
]);
export type CountedOver = z.infer<typeof CountedOverSchema>;
export const CountedOver = CountedOverSchema.enum;

/** What an option needs to win. Every organisation can make its own. */
export const MajoritySchema = z
  .object({
    id: z.string().min(1).max(60),
    name: z.string().trim().min(1, 'The name is required').max(80),
    /** Null when the option with the most votes wins. */
    needed: FractionSchema.refine(({ numerator }) => numerator > 0, {
      message: 'A majority needs more than nothing',
    }).nullable(),
    /** Whether exactly the needed part is enough. */
    isInclusive: z.boolean(),
    countedOver: CountedOverSchema,
  })
  .refine(
    ({ needed, isInclusive }) => isInclusive || !needed || needed.numerator < needed.denominator,
    { path: ['isInclusive'], message: 'Nothing can be more than all votes' },
  )
  // Otherwise the percentages would be over something that no text on the screen mentions.
  .refine(({ needed, countedOver }) => needed || countedOver === 'VOTES_FOR_OPTIONS', {
    path: ['countedOver'],
    message: 'The most votes are only counted over the votes for an option',
  });
export type Majority = z.infer<typeof MajoritySchema>;

export const MAX_MAJORITIES = 30;
const isUnique = (values: string[]) => new Set(values).size === values.length;

export const MajoritiesSchema = z
  .array(MajoritySchema)
  .min(1)
  .max(MAX_MAJORITIES)
  .refine((list) => isUnique(list.map(({ id }) => id)), 'Two majorities have the same id')
  .refine(
    (list) => isUnique(list.map(({ name }) => name.toLowerCase())),
    'Two majorities have the same name',
  );

/** ESN Statutes 33.2, July 2026. The names are only a start: every organisation can change them. */
export const DEFAULT_MAJORITIES: Majority[] = [
  {
    id: 'RELATIVE',
    name: 'Relative majority',
    needed: null,
    isInclusive: false,
    countedOver: 'VOTES_FOR_OPTIONS',
  },
  {
    id: 'SIMPLE',
    name: 'Simple majority',
    needed: { numerator: 1, denominator: 2 },
    isInclusive: false,
    countedOver: 'VOTES_FOR_OPTIONS',
  },
  {
    // 33.2(c): "more than two-thirds (2/3) of the votes cast", so exactly 2/3 is not enough.
    id: 'TWO_THIRDS',
    name: 'Two-thirds majority',
    needed: { numerator: 2, denominator: 3 },
    isInclusive: false,
    countedOver: 'VOTES_FOR_OPTIONS',
  },
];

/** Reads what is stored. Something unreadable gives the defaults instead of an error. */
export function parseMajorities(stored: unknown): Majority[] {
  return MajoritiesSchema.safeParse(stored).data ?? DEFAULT_MAJORITIES;
}

/** The majority that one of the assembly rules points to. */
export function findMajority(majorities: readonly Majority[], id: string): Majority {
  // The defaults are for a rule that was added after an organisation removed a majority.
  const majority = [...majorities, ...DEFAULT_MAJORITIES].find((item) => item.id === id);
  if (!majority) throw new Error(`There is no majority "${id}"`);
  return majority;
}
