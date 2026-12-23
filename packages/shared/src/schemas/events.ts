import { z } from 'zod';

export const GaEventSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** First day of the assembly. The deadlines for proposals count back from it. */
  startsOn: z.iso.date().nullable(),
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type GaEventDto = z.infer<typeof GaEventSchema>;

export const GaEventsListResponseSchema = z.object({
  events: z.array(GaEventSchema),
});

export const CreateGaEventSchema = z.object({
  name: z.string().trim().min(1, 'Event name is required').max(140),
  /** Left out: stays as it is. */
  startsOn: z.iso.date().nullable().optional(),
});

export type CreateGaEventInput = z.infer<typeof CreateGaEventSchema>;

export const UpdateGaEventSchema = CreateGaEventSchema;
export type UpdateGaEventInput = z.infer<typeof UpdateGaEventSchema>;
