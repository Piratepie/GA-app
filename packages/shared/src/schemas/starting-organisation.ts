import { z } from 'zod';

const PickedOrganisationSchema = z.object({ code: z.string(), name: z.string() });
export type PickedOrganisation = z.infer<typeof PickedOrganisationSchema>;
/** The part of a National Organisation that is stored with a pick. */
export const PickedOrganisationListSchema = z.array(PickedOrganisationSchema);

export const StartingOrganisationPickSchema = PickedOrganisationSchema.extend({
  id: z.string(),
  /** Everybody who could have been picked, in the order of the wheel. */
  organisations: PickedOrganisationListSchema,
  /** Why there was a new pick; null for the first one of an event. */
  reason: z.string().nullable(),
  pickedAt: z.string(),
  /** Null when the data of that member was removed. */
  pickedBy: z.string().nullable(),
});
export type StartingOrganisationPickDto = z.infer<typeof StartingOrganisationPickSchema>;

export const StartingOrganisationSchema = z.object({
  event: z.object({ id: z.string(), name: z.string() }),
  canPick: z.boolean(),
  /** Who can be picked now: the National Organisations with the right to vote. */
  organisations: PickedOrganisationListSchema,
  /** The newest first. That one counts; the others show that there was more than one pick. */
  picks: z.array(StartingOrganisationPickSchema),
});
export type StartingOrganisationDto = z.infer<typeof StartingOrganisationSchema>;

export const PickStartingOrganisationSchema = z
  .object({
    /** The pick that the user saw, so that a double tap or a second person cannot pick again. */
    replacesPickId: z.string().min(1).nullable().default(null),
    reason: z.string().trim().max(300).default(''),
  })
  .refine((input) => input.replacesPickId === null || input.reason !== '', {
    path: ['reason'],
    message: 'A new pick needs a reason',
  });
export type PickStartingOrganisationInput = z.input<typeof PickStartingOrganisationSchema>;
export type PickStartingOrganisation = z.output<typeof PickStartingOrganisationSchema>;
