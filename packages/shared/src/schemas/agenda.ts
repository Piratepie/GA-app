import { z } from 'zod';
import { MotionSchema } from './motions.js';
import { UserSummarySchema } from './users.js';

const isoDate = z.iso.datetime({ offset: true });

/**
 * SPEAK waits its turn. RESPONSE (somebody who was named, Internal Rules 3.6) suspends the list, so
 * it comes first. PROCEDURAL is only on old lists: procedural proposals are motions now.
 */
export const SpeakerRequestTypeSchema = z.enum(['SPEAK', 'RESPONSE', 'PROCEDURAL']);
export type SpeakerRequestType = z.infer<typeof SpeakerRequestTypeSchema>;
export const SpeakerRequestType = SpeakerRequestTypeSchema.enum;

/** What somebody wants to do with the floor. It does not change the order (Statutes 38.12). */
export const SpeakerKindSchema = z.enum(['QUESTION', 'COMMENT', 'DISCUSSION']);
export type SpeakerKind = z.infer<typeof SpeakerKindSchema>;
export const SpeakerKind = SpeakerKindSchema.enum;

export const SPEAKER_TITLE_MAX = 100;
/** Has to fit on the projector; f36-live-agenda.spec.ts checks it on a small one. */
export const SPEAKER_CONTEXT_MAX = 600;

export const SpeakerSchema = z.object({
  id: z.string(),
  type: SpeakerRequestTypeSchema,
  /** Null for somebody the chair added by name. */
  user: UserSummarySchema.nullable(),
  name: z.string(),
  /** Null for a response or somebody the chair added. */
  kind: SpeakerKindSchema.nullable(),
  /** What they want to speak about. Empty for a response or somebody the chair added. */
  title: z.string(),
  /** More about it, for whoever has to answer. */
  context: z.string(),
  isOwn: z.boolean(),
  calledAt: z.string().nullable(),
  /** Who covered this question, so that it did not need the floor any more. */
  coveredBy: z.string().nullable(),
  /** Why the chair did not give this question the floor. */
  rejectionReason: z.string().nullable(),
});
export type SpeakerDto = z.infer<typeof SpeakerSchema>;

/** `name` is null when the current user may not see what is linked yet. */
const AgendaLinkSchema = z.object({ id: z.string(), name: z.string().nullable() });

export const AgendaItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  /** The context is fetched when somebody opens the item, because this list is sent very often. */
  hasContext: z.boolean(),
  canEditContext: z.boolean(),
  /** What the chair filled in. Empty when it follows the item before it. */
  startsAt: z.string().nullable(),
  minutes: z.number().int().nullable(),
  /** When it really started and ended. */
  startedAt: z.string().nullable(),
  doneAt: z.string().nullable(),
  isDone: z.boolean(),
  proposal: AgendaLinkSchema.nullable(),
  topic: AgendaLinkSchema.nullable(),
  votingSession: AgendaLinkSchema.nullable(),
});
export type AgendaItemDto = z.infer<typeof AgendaItemSchema>;

/** Statutes 37.5: first a provisional agenda, on which delegates can react, and then the final one. */
export const AgendaStageSchema = z.enum(['PROVISIONAL', 'FINAL']);
export type AgendaStage = z.infer<typeof AgendaStageSchema>;
export const AgendaStage = AgendaStageSchema.enum;

export const PublishAgendaSchema = z.object({ stage: AgendaStageSchema });
export type PublishAgendaInput = z.infer<typeof PublishAgendaSchema>;

export const DeadlineStatusSchema = z.enum(['FAR', 'NEAR', 'PAST']);
export type DeadlineStatus = z.infer<typeof DeadlineStatusSchema>;
export const DeadlineStatus = DeadlineStatusSchema.enum;

export const NextPublicationSchema = z.object({
  stage: AgendaStageSchema,
  /** The last day for it, as YYYY-MM-DD, with how close it is. Null when the event has no first day. */
  deadline: z.object({ day: z.string(), status: DeadlineStatusSchema }).nullable(),
  /** The provisional one can still go out late, although the final one is what counts now. */
  isProvisionalMissed: z.boolean(),
});
export type NextPublicationDto = z.infer<typeof NextPublicationSchema>;

export const AgendaSchema = z.object({
  /** Null when there are no events at all. */
  event: z.object({ id: z.string(), name: z.string() }).nullable(),
  canManage: z.boolean(),
  /** Until then only those who can manage it see the items. */
  isPublished: z.boolean(),
  /** The last time that the team sent it out. Null for an agenda that people can only see. */
  publication: z.object({ stage: AgendaStageSchema, publishedAt: z.string() }).nullable(),
  /** What the team has to send out next. Null for members, and when there is nothing left. */
  nextPublication: NextPublicationSchema.nullable(),
  isListOpen: z.boolean(),
  speakingSeconds: z.number().int().nullable(),
  /** Where the plenary can be watched. Hidden together with the items. */
  streamUrl: z.string().nullable(),
  currentItemId: z.string().nullable(),
  /** The assembly changed this agenda, so there is an earlier one to read. */
  wasChanged: z.boolean(),
  items: z.array(AgendaItemSchema),
  speaking: SpeakerSchema.nullable(),
  /** In the order in which they get the floor. */
  waiting: z.array(SpeakerSchema),
  /** Questions about the current item that somebody covered before they got the floor. */
  covered: z.array(SpeakerSchema),
  /** Questions about the current item that the chair rejected. Members only get their own. */
  rejected: z.array(SpeakerSchema),
  /** Whether the current user may make procedural proposals and object to them. */
  canPropose: z.boolean(),
  motions: z.object({
    /** The one the assembly deals with now. It suspends the speakers' list. */
    open: MotionSchema.nullable(),
    /** In the order in which they came in. The chair decides which one is heard first. */
    waiting: z.array(MotionSchema),
    /** Decided during the current item, the last one first. */
    handled: z.array(MotionSchema),
  }),
  /** The clock of the server, to show the speaking time the same on every screen. */
  now: z.string(),
});
export type AgendaDto = z.infer<typeof AgendaSchema>;

const AgendaChangeItemSchema = AgendaItemSchema.pick({
  id: true,
  title: true,
  startsAt: true,
  minutes: true,
});
export type AgendaChangeItem = z.infer<typeof AgendaChangeItemSchema>;

/** With the explanation too, so that everybody can read later what was sent (Statutes 38.13). */
const PublishedAgendaItemSchema = AgendaChangeItemSchema.extend({
  description: z.string(),
  context: z.string(),
});
export type PublishedAgendaItem = z.infer<typeof PublishedAgendaItemSchema>;

/** The earlier agendas: what the team sent out, and what the assembly changed. */
export const AgendaChangesSchema = z.object({
  /** The last one first. */
  publications: z.array(
    z.object({
      id: z.string(),
      stage: AgendaStageSchema,
      publishedAt: z.string(),
      items: z.array(PublishedAgendaItemSchema),
    }),
  ),
  /** The agenda as it is now, to compare with. */
  now: z.array(PublishedAgendaItemSchema),
  /** What the assembly adopted, the last one first. */
  changes: z.array(
    z.object({
      id: z.string(),
      /** What was proposed. */
      reason: z.string(),
      adoptedAt: z.string(),
      before: z.array(AgendaChangeItemSchema),
      /** For the last change this is the agenda as it is now. */
      after: z.array(AgendaChangeItemSchema),
    }),
  ),
});
export type AgendaChangesDto = z.infer<typeof AgendaChangesSchema>;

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

export const AddAgendaItemSchema = SaveAgendaItemSchema.extend({
  /** Only for an item without a time. One with a time goes before the first that starts later. */
  afterItemId: z.string().min(1).optional(),
});
export type AddAgendaItemInput = z.infer<typeof AddAgendaItemSchema>;

/** Rich text about an item: an explanation, and links to documents. */
export const AgendaItemContextSchema = z.object({ content: z.string().max(50_000) });
export type AgendaItemContextDto = z.infer<typeof AgendaItemContextSchema>;

export const SaveAgendaItemContextSchema = AgendaItemContextSchema.extend({
  /** What the writer started from, so that two writers cannot overwrite each other unseen. */
  previous: z.string(),
});
export type SaveAgendaItemContextInput = z.infer<typeof SaveAgendaItemContextSchema>;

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

export const RequestFloorSchema = z
  .object({
    type: SpeakerRequestTypeSchema.exclude(['PROCEDURAL']).default('SPEAK'),
    /** Only for the chair, to add somebody who has no phone at hand. */
    name: z.string().trim().min(1).max(140).optional(),
    /** What they saw as the current item, to refuse a question that comes too late. */
    itemId: z.string().min(1).optional(),
    kind: SpeakerKindSchema.optional(),
    title: z.string().trim().max(SPEAKER_TITLE_MAX).default(''),
    context: z.string().trim().max(SPEAKER_CONTEXT_MAX).default(''),
  })
  // Somebody who was named, or who only raised a hand in the room, should not have to type first.
  .refine((input) => input.type === 'RESPONSE' || input.name || (input.kind && input.title), {
    path: ['title'],
    message: 'Say what kind of request it is and what you want to speak about',
  });
export type RequestFloorInput = z.infer<typeof RequestFloorSchema>;
export type RequestFloorPayload = z.input<typeof RequestFloorSchema>;

export const CoverQuestionSchema = z.object({
  /** A name in free text, because a presenter is often not on the speakers' list. */
  coveredBy: z.string().trim().min(1).max(140),
});
export type CoverQuestionInput = z.infer<typeof CoverQuestionSchema>;

export const RejectQuestionSchema = z.object({ reason: z.string().trim().min(1).max(300) });
export type RejectQuestionInput = z.infer<typeof RejectQuestionSchema>;
