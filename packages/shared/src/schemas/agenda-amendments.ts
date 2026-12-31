import { z } from 'zod';
import { UserSummarySchema } from './users.js';

/**
 * A procedural question on the agenda: to change it, or about one item. Before the assembly the team
 * decides about the agenda (Statutes 37.5), and from then on the assembly does (38.11).
 */
export const AgendaAmendmentStatusSchema = z.enum([
  'SUBMITTED',
  'ACCEPTED',
  'DECLINED',
  'WITHDRAWN',
]);
export type AgendaAmendmentStatus = z.infer<typeof AgendaAmendmentStatusSchema>;
export const AgendaAmendmentStatus = AgendaAmendmentStatusSchema.enum;

export const AgendaAmendmentSchema = z.object({
  id: z.string(),
  /** The item as it was called then. Null when it is about changing the agenda. */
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

/** One that somebody asked in a topic of the event. It is handled there, like any other question. */
export const TopicProceduralQuestionSchema = z.object({
  id: z.string(),
  topic: z.object({ id: z.string(), name: z.string() }),
  summary: z.string(),
  text: z.string(),
  user: UserSummarySchema,
  isOwn: z.boolean(),
  isDiscussed: z.boolean(),
  completedAt: z.string().nullable(),
  numOfAnswers: z.number().int(),
  createdAt: z.string(),
});
export type TopicProceduralQuestionDto = z.infer<typeof TopicProceduralQuestionSchema>;

export const AgendaAmendmentListSchema = z.object({
  /** Whether the current user may ask one now. */
  canPropose: z.boolean(),
  /**
   * The topics of items in which the current user can ask one. A question about such an item belongs
   * there, so that the people who follow the topic see it.
   */
  askInTopicIds: z.array(z.string()),
  fromTopics: z.array(TopicProceduralQuestionSchema),
  /** In the order in which they came in. */
  amendments: z.array(AgendaAmendmentSchema),
});
export type AgendaAmendmentListDto = z.infer<typeof AgendaAmendmentListSchema>;

export const ProposeAgendaAmendmentSchema = z.object({
  /** Null to change the agenda, such as to add or move an item. */
  itemId: z.string().min(1).nullable(),
  text: z.string().trim().min(1).max(2_000),
});
export type ProposeAgendaAmendmentInput = z.infer<typeof ProposeAgendaAmendmentSchema>;

export const AnswerAgendaAmendmentSchema = z
  .object({
    status: AgendaAmendmentStatusSchema.exclude(['SUBMITTED', 'WITHDRAWN']),
    answer: z.string().trim().max(1_000).default(''),
    /** What the team member saw, so that two of them cannot overwrite each other unseen. */
    previousAnsweredAt: z.string().nullable(),
  })
  .refine((input) => input.status === 'ACCEPTED' || input.answer !== '', {
    path: ['answer'],
    message: 'Say why you decline it',
  });
export type AnswerAgendaAmendmentInput = z.infer<typeof AnswerAgendaAmendmentSchema>;
