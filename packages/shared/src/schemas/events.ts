import { z } from 'zod';

export const GaEventSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** First day of the assembly. Proposals and registrations come in until then. */
  startsOn: z.iso.date().nullable(),
  /** Null when it is one day, or not known yet. */
  endsOn: z.iso.date().nullable(),
  /** As the letter to delegate a vote names it, such as "Amsterdam, Netherlands (online)". */
  place: z.string().nullable(),
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type GaEventDto = z.infer<typeof GaEventSchema>;

export const GaEventsListResponseSchema = z.object({
  events: z.array(GaEventSchema),
  /** What every screen shows when nobody chose an event. Null when there are no events. */
  currentEventId: z.string().nullable(),
});
export type GaEventsListDto = z.infer<typeof GaEventsListResponseSchema>;

export const CreateGaEventSchema = z.object({
  name: z.string().trim().min(1, 'Event name is required').max(140),
  /** What is left out stays as it is. */
  startsOn: z.iso.date().nullable().optional(),
  endsOn: z.iso.date().nullable().optional(),
  place: z.string().trim().max(200).nullable().optional(),
});

export type CreateGaEventInput = z.infer<typeof CreateGaEventSchema>;

export const UpdateGaEventSchema = CreateGaEventSchema;
export type UpdateGaEventInput = z.infer<typeof UpdateGaEventSchema>;
