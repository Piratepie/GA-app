import { z } from 'zod';

/** A part of something, such as 1/2, kept as two whole numbers so that it is always exact. */
export const FractionSchema = z
  .object({
    numerator: z.number().int().min(0),
    denominator: z.number().int().min(1).max(100),
  })
  .refine(({ numerator, denominator }) => numerator <= denominator, {
    path: ['numerator'],
    message: 'A part cannot be more than the whole',
  });
export type Fraction = z.infer<typeof FractionSchema>;

export const isSameFraction = (a: Fraction, b: Fraction): boolean =>
  a.numerator * b.denominator === b.numerator * a.denominator;
