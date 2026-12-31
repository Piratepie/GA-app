import { z } from 'zod';
import { PaginationMetaSchema, PaginationQuerySchema } from './common.js';

/**
 * Everything the activity log can say, as `area.what`. The text for each is in the translation
 * file under `activity.actions`. Entries are kept for years, so never rename one.
 */
export const ACTIVITY_ACTIONS = [
  'account.signedIn',
  'account.becameAdmin',
  'access.changed',
  'access.memberRemoved',
  'access.unusedAccountsRemoved',
  'settings.changed',
  'settings.cleanedUp',
  'settings.deletionPostponed',
  'settings.oldDataDeleted',
  'roles.created',
  'roles.changed',
  'roles.deleted',
  'emails.changed',
  'emails.reset',
  'emails.tested',
  'categories.created',
  'categories.changed',
  'categories.archived',
  'categories.unarchived',
  'categories.deleted',
  'events.created',
  'events.changed',
  'events.archived',
  'events.unarchived',
  'events.deleted',
  'badges.created',
  'badges.changed',
  'badges.deleted',
  'badges.given',
  'badges.takenBack',
  'badges.ruleChanged',
  'dashboard.newsCreated',
  'dashboard.newsChanged',
  'dashboard.newsArchived',
  'dashboard.newsUnarchived',
  'dashboard.newsDeleted',
  'dashboard.deadlineCreated',
  'dashboard.deadlineChanged',
  'dashboard.deadlineDeleted',
  'dashboard.googleCalendarLinked',
  'dashboard.googleCalendarLabelled',
  'dashboard.googleCalendarUnlinked',
  'dashboard.linkCreated',
  'dashboard.linkChanged',
  'dashboard.linkMoved',
  'dashboard.linkDeleted',
  'agenda.changed',
  'agenda.deleted',
  'agenda.published',
  'agenda.itemAdded',
  'agenda.itemChanged',
  'agenda.itemDeleted',
  'agenda.itemTicked',
  'agenda.imported',
  'agenda.restored',
  'agenda.reordered',
  'agenda.currentChanged',
  // There was a speakers' list once. These are only in old entries.
  'agenda.floorRequested',
  'agenda.floorGiven',
  'agenda.floorFinished',
  'agenda.floorRemoved',
  'agenda.questionCovered',
  'agenda.questionRejected',
  'agenda.startingOrganisationPicked',
  'agenda.amendmentMade',
  'agenda.amendmentAnswered',
  'agenda.amendmentWithdrawn',
  'proposals.submitted',
  'proposals.changed',
  'proposals.withdrawn',
  'proposals.reviewed',
  'proposals.decided',
  'proposals.deleted',
  'topics.created',
  'topics.createdFromApplication',
  'topics.changed',
  'topics.opened',
  'topics.closed',
  'topics.archived',
  'topics.unarchived',
  'topics.copied',
  'topics.deleted',
  'topics.exported',
  'topics.related',
  'topics.unrelated',
  'topics.questionAsked',
  'topics.questionChanged',
  'topics.questionDeleted',
  'topics.answered',
  'topics.answerChanged',
  'topics.answerDeleted',
  'topics.messagePosted',
  'topics.messageDone',
  'topics.messageReopened',
  'topics.messageDeleted',
  'topics.messageDeletedAndBanned',
  'topics.duplicateMarked',
  'topics.duplicateUnmarked',
  'opportunities.created',
  'opportunities.changed',
  'opportunities.opened',
  'opportunities.closed',
  'opportunities.archived',
  'opportunities.unarchived',
  'opportunities.copied',
  'opportunities.deleted',
  'opportunities.applied',
  'opportunities.applicationChanged',
  'opportunities.applicationWithdrawn',
  'opportunities.applicationApproved',
  'opportunities.applicationRejected',
  'opportunities.applicationsViewed',
  'opportunities.applicationsExported',
  'opportunities.fileOpened',
  'voting.created',
  'voting.changed',
  'voting.archived',
  'voting.unarchived',
  'voting.copied',
  'voting.deleted',
  'voting.ballotsChanged',
  'voting.votersAdded',
  'voting.votersImported',
  'voting.voterRemoved',
  'voting.votersExported',
  'voting.planned',
  'voting.planCancelled',
  'voting.started',
  'voting.startedAsPlanned',
  'voting.extended',
  'voting.stopped',
  'voting.endedEarly',
  'voting.seatReassigned',
  'voting.guestCodeMade',
  'voting.countRecorded',
  'voting.presenceChanged',
  'voting.rollCallPublished',
  'voting.resultsPublished',
  'voting.resultsExported',
  'voting.weightsPublished',
  'voting.weightsWithdrawn',
  'voting.registeredVotersSeated',
  'organisations.added',
  'organisations.changed',
  'organisations.deleted',
  'organisations.imported',
  'organisations.listChanged',
  'organisations.regionAdded',
  'organisations.regionChanged',
  'organisations.regionDeleted',
  'delegations.registered',
  'delegations.signed',
  'delegations.proxyAnswered',
  'delegations.reviewed',
  'delegations.deleted',
  'decisions.added',
  'decisions.changed',
  'decisions.deleted',
  'decisions.imported',
  'decisions.voteChanged',
  'legal.added',
  'legal.changed',
  'legal.moved',
  'legal.deleted',
  'rehearsal.started',
  'rehearsal.ended',
  'log.exported',
  'log.personalDataRemoved',
  'log.missed',
  /** A new kind of action that nobody has described here yet */
  'other.action',
] as const;
export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

export const areaOf = (action: string): string => action.split('.')[0] ?? '';
export const ACTIVITY_AREAS = [...new Set(ACTIVITY_ACTIONS.map(areaOf))];

export const ActivityActorKindSchema = z.enum(['ADMIN', 'ROLE', 'MEMBER', 'SYSTEM']);
export type ActivityActorKind = z.infer<typeof ActivityActorKindSchema>;
export const ActivityActorKind = ActivityActorKindSchema.enum;

const ValueSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/** One field that changed: a single value, a list, or a text too long to show the difference of. */
export const ActivityChangeSchema = z.object({
  field: z.string(),
  from: ValueSchema.optional(),
  to: ValueSchema.optional(),
  added: z.array(z.string()).optional(),
  removed: z.array(z.string()).optional(),
});
export type ActivityChange = z.infer<typeof ActivityChangeSchema>;

export const ActivityDetailsSchema = z.object({
  /** Name of the thing at that moment, because it can be renamed or deleted later */
  label: z.string().optional(),
  /** Usernames of the people it was about */
  people: z.array(z.string()).optional(),
  changes: z.array(ActivityChangeSchema).optional(),
  count: z.number().int().optional(),
});
export type ActivityDetails = z.infer<typeof ActivityDetailsSchema>;

export const ActivityEntrySchema = z.object({
  seq: z.number().int(),
  at: z.string(),
  action: z.string(),
  actorKind: ActivityActorKindSchema,
  /** Null for the app itself, and when the name was taken out */
  actor: z.object({ id: z.string(), name: z.string() }).nullable(),
  /** Null when the details were taken out */
  details: ActivityDetailsSchema.omit({ people: true })
    .extend({ people: z.array(z.object({ id: z.string(), name: z.string() })) })
    .nullable(),
});
export type ActivityEntryDto = z.infer<typeof ActivityEntrySchema>;

export const ActivityFilterSchema = z.object({
  search: z.string().trim().max(100).default(''),
  area: z.string().max(40).default(''),
  /** ELEVATED is everybody who was more than an ordinary member at that moment. */
  who: z.enum(['', 'ELEVATED', ...ActivityActorKindSchema.options]).default(''),
  from: z.iso.datetime().optional(),
  until: z.iso.datetime().optional(),
});
export type ActivityFilter = z.infer<typeof ActivityFilterSchema>;
export const ActivityQuerySchema = ActivityFilterSchema.extend(PaginationQuerySchema.shape);

export const ActivityListSchema = z.object({
  entries: z.array(ActivityEntrySchema),
  meta: PaginationMetaSchema,
});
export type ActivityListDto = z.infer<typeof ActivityListSchema>;

export const FingerprintSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[0-9a-f]{64}$/, 'A fingerprint has 64 letters and digits');

export const ActivityCheckSchema = z.object({
  isIntact: z.boolean(),
  entries: z.number().int(),
  /** The first entry that is missing or was changed */
  brokenAt: z.number().int().nullable(),
  /** Hash of the newest entry; it stands for the whole log up to there */
  fingerprint: z.string().nullable(),
  /** The entry with the fingerprint that was asked for; null when it is not in the log */
  match: z.object({ seq: z.number().int(), at: z.string() }).nullable(),
});
export type ActivityCheckDto = z.infer<typeof ActivityCheckSchema>;
