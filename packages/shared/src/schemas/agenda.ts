import { z } from 'zod';
import { UserSummarySchema } from './users.js';

const isoDate = z.iso.datetime({ offset: true });

/**
 * SPEAK waits its turn. PROCEDURAL (a procedural proposal, Statutes 38.11) and RESPONSE (somebody
 * who was named, Internal Rules 3.6) suspend the list, so they come first.
 */
export const SpeakerRequestTypeSchema = z.enum(['SPEAK', 'RESPONSE', 'PROCEDURAL']);
export type SpeakerRequestType = z.infer<typeof SpeakerRequestTypeSchema>;

export const SpeakerSchema = z.object({
  id: z.string(),
  type: SpeakerRequestTypeSchema,
  /** Null for somebody the chair added by name. */
  user: UserSummarySchema.nullable(),
  name: z.string(),
  isOwn: z.boolean(),
  calledAt: z.string().nullable(),
});
export type SpeakerDto = z.infer<typeof SpeakerSchema>;

/** `name` is null when the current user may not see what is linked yet. */
const AgendaLinkSchema = z.object({ id: z.string(), name: z.string().nullable() });

export const AgendaItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  startsAt: z.string().nullable(),
  minutes: z.number().int().nullable(),
  isDone: z.boolean(),
  proposal: AgendaLinkSchema.nullable(),
  topic: AgendaLinkSchema.nullable(),
  votingSession: AgendaLinkSchema.nullable(),
});
export type AgendaItemDto = z.infer<typeof AgendaItemSchema>;

export const AgendaSchema = z.object({
  /** Null when there are no events at all. */
  event: z.object({ id: z.string(), name: z.string() }).nullable(),
  canManage: z.boolean(),
  /** Until then only those who can manage it see the items. */
  isPublished: z.boolean(),
  isListOpen: z.boolean(),
  speakingSeconds: z.number().int().nullable(),
  /** Where the plenary can be watched. Hidden together with the items. */
  streamUrl: z.string().nullable(),
  currentItemId: z.string().nullable(),
  items: z.array(AgendaItemSchema),
  speaking: SpeakerSchema.nullable(),
  /** In the order in which they get the floor. */
  waiting: z.array(SpeakerSchema),
  /** The clock of the server, to show the speaking time the same on every screen. */
  now: z.string(),
});
export type AgendaDto = z.infer<typeof AgendaSchema>;

export const SaveAgendaItemSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5_000).default(''),
  startsAt: isoDate.nullable().default(null),
  minutes: z.number().int().min(1).max(1_440).nullable().default(null),
  proposalId: z.string().min(1).nullable().default(null),
  topicId: z.string().min(1).nullable().default(null),
  votingSessionId: z.string().min(1).nullable().default(null),
});
export type SaveAgendaItemInput = z.infer<typeof SaveAgendaItemSchema>;

export const UpdateAgendaSchema = z
  .object({
    isPublished: z.boolean(),
    isListOpen: z.boolean(),
    speakingSeconds: z.number().int().min(10).max(3_600).nullable(),
    streamUrl: z
      .url({ protocol: /^https$/ })
      .max(500)
      .nullable(),
  })
  .partial();
export type UpdateAgendaInput = z.infer<typeof UpdateAgendaSchema>;

/** All items of the event, in their new order. */
export const OrderAgendaSchema = z.object({ itemIds: z.array(z.string()).max(500) });

export const SetCurrentAgendaItemSchema = z.object({
  /** Null: the plenary has a break. */
  itemId: z.string().min(1).nullable(),
  /** Ticks off the item that was current until now. */
  completePrevious: z.boolean().default(true),
});
export type SetCurrentAgendaItemInput = z.infer<typeof SetCurrentAgendaItemSchema>;

export const RequestFloorSchema = z.object({
  type: SpeakerRequestTypeSchema.default('SPEAK'),
  /** Only for the chair, to add somebody who has no phone at hand. */
  name: z.string().trim().min(1).max(140).optional(),
});
export type RequestFloorInput = z.infer<typeof RequestFloorSchema>;
