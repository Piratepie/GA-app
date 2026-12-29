import { z } from 'zod';
import { CategoryColorSchema } from './categories.js';

const isoDate = z.iso.datetime({ offset: true });

export const CalendarEntryTypeSchema = z.enum(['EVENT', 'DEADLINE', 'TASK']);
export type CalendarEntryType = z.infer<typeof CalendarEntryTypeSchema>;
export const CalendarEntryType = CalendarEntryTypeSchema.enum;

/** What a calendar entry can point to. */
export const CalendarLinkTypeSchema = z.enum([
  'OPPORTUNITY',
  'TOPIC',
  'PROPOSAL',
  'VOTE',
  'COMMUNICATION',
]);
export type CalendarLinkType = z.infer<typeof CalendarLinkTypeSchema>;
export const CalendarLinkType = CalendarLinkTypeSchema.enum;

export const CalendarLinkSchema = z.object({
  type: CalendarLinkTypeSchema,
  id: z.string(),
  /** Null when the current user may not see what is linked (yet). */
  name: z.string().nullable(),
});
export type CalendarLinkDto = z.infer<typeof CalendarLinkSchema>;

/**
 * MANUAL is written by the team, and GOOGLE comes from a linked Google Calendar. The others follow from what the app already knows, so they change
 * along with it and nobody has to enter them twice.
 */
export const CalendarSourceSchema = z.enum([
  'MANUAL',
  'GOOGLE',
  'ASSEMBLY',
  'PROPOSALS_BOARD',
  'PROPOSALS_GENERAL',
  'PROPOSALS_AMENDMENT',
  'OPPORTUNITY',
  'OPPORTUNITY_OPENS',
  'TOPIC',
  'TOPIC_OPENS',
  'LIVE_TOPIC',
  'VOTE_OPENS',
]);
export type CalendarSource = z.infer<typeof CalendarSourceSchema>;
export const CalendarSource = CalendarSourceSchema.enum;

export const CalendarItemSchema = z.object({
  id: z.string(),
  source: CalendarSourceSchema,
  type: CalendarEntryTypeSchema,
  /** For automatic items: the name of what it is about. */
  name: z.string(),
  /**
   * An all-day item is about calendar days, the same for everybody: its moments are 00:00 UTC of
   * the first and the last day.
   */
  startsAt: z.string(),
  endsAt: z.string().nullable(),
  isAllDay: z.boolean(),
  location: z.string(),
  /** Who it is for. */
  target: z.string(),
  /** What has to be done, in a few words. */
  action: z.string(),
  actionColor: CategoryColorSchema.nullable(),
  eventId: z.string().nullable(),
  eventName: z.string().nullable(),
  /** The Google Calendar it comes from. */
  calendarName: z.string().nullable(),
  links: z.array(CalendarLinkSchema),
});
export type CalendarItemDto = z.infer<typeof CalendarItemSchema>;

export const CalendarEntrySchema = CalendarItemSchema.extend({
  /** Sanitised HTML. */
  description: z.string(),
  notifyScheduledAt: z.string().nullable(),
  notifiedAt: z.string().nullable(),
});
export type CalendarEntryDto = z.infer<typeof CalendarEntrySchema>;

export const CalendarItemsResponseSchema = z.object({ items: z.array(CalendarItemSchema) });
export type CalendarItemsDto = z.infer<typeof CalendarItemsResponseSchema>;

/** `address` is null as long as somebody has no subscription. */
export const CalendarSubscriptionSchema = z.object({ address: z.string().nullable() });
export type CalendarSubscriptionDto = z.infer<typeof CalendarSubscriptionSchema>;

const MAX_RANGE_MS = 800 * 24 * 60 * 60_000;

export const CalendarQuerySchema = z.object({ from: isoDate, to: isoDate }).refine(
  ({ from, to }) => {
    const length = Date.parse(to) - Date.parse(from);
    return length > 0 && length <= MAX_RANGE_MS;
  },
  { path: ['to'], message: 'Ask for a period of at most 800 days' },
);
export type CalendarQuery = z.infer<typeof CalendarQuerySchema>;

export const LinkedCalendarQuerySchema = z.object({
  type: CalendarLinkTypeSchema,
  id: z.string().min(1),
});
export type LinkedCalendarQuery = z.infer<typeof LinkedCalendarQuerySchema>;

/** An entry may lie in the past, so that a mistake can still be corrected afterwards. */
export const SaveCalendarEntrySchema = z
  .object({
    type: CalendarEntryTypeSchema.default('DEADLINE'),
    name: z.string().trim().min(1).max(200),
    startsAt: isoDate,
    endsAt: isoDate.nullable().default(null),
    isAllDay: z.boolean().default(false),
    location: z.string().trim().max(200).default(''),
    target: z.string().trim().max(200).default(''),
    action: z.string().trim().max(200).default(''),
    actionColor: CategoryColorSchema.nullable().optional(),
    description: z.string().trim().max(200_000).default(''),
    eventId: z.string().min(1).nullable().optional(),
    /** When to e-mail everybody. `null` never does. */
    notifyScheduledAt: isoDate.nullable().optional(),
    links: z
      .array(CalendarLinkSchema.pick({ type: true, id: true }))
      .max(30)
      .default([]),
  })
  .refine(({ startsAt, endsAt }) => !endsAt || Date.parse(endsAt) >= Date.parse(startsAt), {
    path: ['endsAt'],
    message: 'The end must not be before the start',
  });
export type SaveCalendarEntryInput = z.infer<typeof SaveCalendarEntrySchema>;
export type SaveCalendarEntryPayload = z.input<typeof SaveCalendarEntrySchema>;

/** NOT_FOUND: the address is wrong, or the calendar is not shared any more. */
export const GoogleCalendarProblemSchema = z.enum(['NOT_FOUND', 'UNREACHABLE', 'UNREADABLE']);
export type GoogleCalendarProblem = z.infer<typeof GoogleCalendarProblemSchema>;
export const GoogleCalendarProblem = GoogleCalendarProblemSchema.enum;

/** Without the address: a secret one gives access to the whole calendar. */
export const GoogleCalendarSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** The label of all its events, because Google does not say what is a deadline. */
  type: CalendarEntryTypeSchema,
  /** The last time that Google answered. */
  refreshedAt: z.string(),
  problem: GoogleCalendarProblemSchema.nullable(),
});
export type GoogleCalendarDto = z.infer<typeof GoogleCalendarSchema>;

export const GoogleCalendarsResponseSchema = z.object({
  calendars: z.array(GoogleCalendarSchema),
});
export type GoogleCalendarsDto = z.infer<typeof GoogleCalendarsResponseSchema>;

export const LinkGoogleCalendarSchema = z.object({
  name: z.string().trim().min(1).max(80),
  address: z.string().trim().min(1).max(1000),
  type: CalendarEntryTypeSchema.default('EVENT'),
});
export type LinkGoogleCalendarInput = z.infer<typeof LinkGoogleCalendarSchema>;

export const LabelGoogleCalendarSchema = z.object({ type: CalendarEntryTypeSchema });
export type LabelGoogleCalendarInput = z.infer<typeof LabelGoogleCalendarSchema>;
