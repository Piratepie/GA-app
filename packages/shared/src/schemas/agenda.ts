import { z } from 'zod';

const isoDate = z.iso.datetime({ offset: true });

/** `name` is null when the current user may not see what is linked yet. */
const AgendaLinkSchema = z.object({ id: z.string(), name: z.string().nullable() });

export const AgendaItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  /** The context is fetched when somebody opens the item, because this list is sent very often. */
  hasContext: z.boolean(),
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

export const PublishAgendaSchema = z.object({
  stage: AgendaStageSchema,
  /** Not for a small correction: a full room would get a notification about it. */
  notify: z.boolean().default(true),
});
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
  /** Not every event has an agenda: the team creates it, or adds the first item. */
  exists: z.boolean(),
  /** Until then only those who can manage it see the items. */
  isPublished: z.boolean(),
  /** The last time that the team sent it out. Null for an agenda that people can only see. */
  publication: z.object({ stage: AgendaStageSchema, publishedAt: z.string() }).nullable(),
  /** What the team has to send out next. Null for members, and when there is nothing left. */
  nextPublication: NextPublicationSchema.nullable(),
  /** Where the plenary can be watched. Hidden together with the items. */
  streamUrl: z.string().nullable(),
  currentItemId: z.string().nullable(),
  /** The assembly changed this agenda, so there is an earlier one to read. */
  wasChanged: z.boolean(),
  items: z.array(AgendaItemSchema),
  /** The clock of the server, to show the same time on every screen. */
  now: z.string(),
});
export type AgendaDto = z.infer<typeof AgendaSchema>;

export const AgendaChangeItemSchema = AgendaItemSchema.pick({
  id: true,
  title: true,
  startsAt: true,
  minutes: true,
});
export type AgendaChangeItem = z.infer<typeof AgendaChangeItemSchema>;

/** With the explanation too, so that everybody can read later what was sent (Statutes 38.13). */
export const PublishedAgendaItemSchema = AgendaChangeItemSchema.extend({
  description: z.string(),
  context: z.string(),
  /** Only for the team, and not on copies from before the app kept them. */
  proposalId: z.string().nullable().optional(),
  topicId: z.string().nullable().optional(),
  votingSessionId: z.string().nullable().optional(),
});
export type PublishedAgendaItem = z.infer<typeof PublishedAgendaItemSchema>;

/** The earlier agendas: what the team sent out and edited, and what the assembly changed. */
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
  /** Each time that somebody of the team worked on it, the last one first. Empty for members. */
  edits: z.array(
    z.object({
      id: z.string(),
      editedAt: z.string(),
      /** Null for the agenda from before the first edit that was kept, or when the account is gone. */
      editor: z.string().nullable(),
      items: z.array(PublishedAgendaItemSchema),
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

/**
 * `previous` is the item as the writer saw it. Only what differs from it is saved, so two people can
 * change different things of one item, and nobody overwrites what they did not see.
 */
export const UpdateAgendaItemSchema = SaveAgendaItemSchema.extend({
  previous: SaveAgendaItemSchema,
});
export type UpdateAgendaItemInput = z.infer<typeof UpdateAgendaItemSchema>;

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
    streamUrl: z
      .url({ protocol: /^https$/ })
      .max(500)
      .nullable(),
  })
  .partial();
export type UpdateAgendaInput = z.infer<typeof UpdateAgendaSchema>;

export const TickAgendaItemSchema = z.object({ isDone: z.boolean() });

export const MAX_AGENDA_ITEMS = 500;

/** The whole agenda as it will be after an import, to compare with the one of now. */
export const AgendaImportPreviewSchema = z.object({ items: z.array(PublishedAgendaItemSchema) });
export type AgendaImportPreviewDto = z.infer<typeof AgendaImportPreviewSchema>;

/** All items of the event, in their new order. */
export const OrderAgendaSchema = z.object({
  itemIds: z.array(z.string()).max(MAX_AGENDA_ITEMS),
  /** The order that the writer saw. */
  previous: z.array(z.string()).max(MAX_AGENDA_ITEMS),
});
export type OrderAgendaInput = z.infer<typeof OrderAgendaSchema>;

export const SetCurrentAgendaItemSchema = z.object({
  /** Null: the plenary has a break. */
  itemId: z.string().min(1).nullable(),
  /** Ticks off the item that was current until now. */
  completePrevious: z.boolean().default(true),
});
export type SetCurrentAgendaItemInput = z.infer<typeof SetCurrentAgendaItemSchema>;
