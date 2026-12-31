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

/** What an option needs to win. */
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

/** What each question of a vote can choose from. The question keeps a copy of its choice. */
export const MAJORITIES: Majority[] = [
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
    // Exactly 2/3 is not enough.
    id: 'TWO_THIRDS',
    name: 'Two-thirds majority',
    needed: { numerator: 2, denominator: 3 },
    isInclusive: false,
    countedOver: 'VOTES_FOR_OPTIONS',
  },
];
