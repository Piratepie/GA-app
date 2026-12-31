import { z } from 'zod';

/** Where the practice GA lives: the same app at the same address, below this path. */
export const REHEARSAL_PATH = '/rehearsal';

export const RehearsalStatusSchema = z.object({
  isRunning: z.boolean(),
  startedAt: z.string().nullable(),
});
export type RehearsalStatusDto = z.infer<typeof RehearsalStatusSchema>;

/**
 * CHAIR can do everything, SCRUTINEER runs votes, DELEGATE votes for a National Organisation,
 * REPRESENTATIVE is from one without having its vote, OBSERVER is from a local section.
 */
export const PracticePersonKindSchema = z.enum([
  'CHAIR',
  'SCRUTINEER',
  'DELEGATE',
  'REPRESENTATIVE',
  'OBSERVER',
]);
export type PracticePersonKind = z.infer<typeof PracticePersonKindSchema>;
export const PracticePersonKind = PracticePersonKindSchema.enum;

export const PracticePersonSchema = z.object({
  id: z.string(),
  name: z.string(),
  country: z.string(),
  kind: PracticePersonKindSchema,
  /** The organisations this person votes for as a proxy, next to their own. */
  proxyFor: z.array(z.string()),
  /** Somebody used this person during the last two hours. */
  isTaken: z.boolean(),
});
export type PracticePersonDto = z.infer<typeof PracticePersonSchema>;

export const PracticePeopleResponseSchema = z.object({ people: z.array(PracticePersonSchema) });

export const EnterRehearsalSchema = z.object({ personId: z.string().min(1).max(140) });

/** How many practice delegates did what was asked. */
export const PracticeActionResponseSchema = z.object({ count: z.number().int() });
export type PracticeActionDto = z.infer<typeof PracticeActionResponseSchema>;
