import { z } from 'zod';
import { UserSummarySchema } from './users.js';

/** What representatives want to change about the provisional agenda (Statutes 37.5). */
export const AgendaAmendmentStatusSchema = z.enum(['SUBMITTED', 'ACCEPTED', 'DECLINED']);
export type AgendaAmendmentStatus = z.infer<typeof AgendaAmendmentStatusSchema>;
export const AgendaAmendmentStatus = AgendaAmendmentStatusSchema.enum;

export const AgendaAmendmentSchema = z.object({
  id: z.string(),
  /** The item as it was called then. Null for the whole agenda. */
  itemTitle: z.string().nullable(),
  text: z.string(),
  status: AgendaAmendmentStatusSchema,
  /** Why the team accepted or declined it. */
  answer: z.string(),
  answeredAt: z.string().nullable(),
  user: UserSummarySchema,
  isOwn: z.boolean(),
  createdAt: z.string(),
});
export type AgendaAmendmentDto = z.infer<typeof AgendaAmendmentSchema>;

export const AgendaAmendmentListSchema = z.object({
  /** Whether the current user may propose one now. */
  canPropose: z.boolean(),
  /** In the order in which they came in. */
  amendments: z.array(AgendaAmendmentSchema),
});
export type AgendaAmendmentListDto = z.infer<typeof AgendaAmendmentListSchema>;

export const ProposeAgendaAmendmentSchema = z.object({
  /** Null for the whole agenda, such as a new item. */
  itemId: z.string().min(1).nullable(),
  text: z.string().trim().min(1).max(2_000),
});
export type ProposeAgendaAmendmentInput = z.infer<typeof ProposeAgendaAmendmentSchema>;

export const AnswerAgendaAmendmentSchema = z
  .object({
    status: AgendaAmendmentStatusSchema.exclude(['SUBMITTED']),
    answer: z.string().trim().max(1_000).default(''),
    /** What the team member saw, so that two of them cannot overwrite each other unseen. */
    previousAnsweredAt: z.string().nullable(),
  })
  .refine((input) => input.status === 'ACCEPTED' || input.answer !== '', {
    path: ['answer'],
    message: 'Say why you decline it',
  });
export type AnswerAgendaAmendmentInput = z.infer<typeof AnswerAgendaAmendmentSchema>;
