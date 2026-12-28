import { z } from 'zod';

/** What people can switch off one by one. Something new is on for everybody until they do. */
export const NotificationGroupSchema = z.enum([
  'agenda',
  'voting',
  'speaking',
  'proposals',
  'topics',
]);
export type NotificationGroup = z.infer<typeof NotificationGroupSchema>;

interface NotificationEventInfo {
  /** Null for what people cannot switch off, because they have to know. */
  group: NotificationGroup | null;
  /** Needs somebody now, so it also pops up on the screen they are looking at. */
  isUrgent: boolean;
}

/**
 * Everything the app can notify about. For a new one: add it here and to
 * `notifications.events` in the translation file, and call `deps.notifier`.
 */
export const NOTIFICATION_EVENTS = {
  'agenda.provisional': { group: 'agenda', isUrgent: false },
  'agenda.final': { group: 'agenda', isUrgent: false },
  // Without a group and also a second time, because the Statutes give the team a last day.
  'agenda.deadline': { group: null, isUrgent: true },
  'agenda.amended': { group: 'agenda', isUrgent: false },
  'agenda.amendmentAccepted': { group: 'agenda', isUrgent: false },
  'agenda.amendmentDeclined': { group: 'agenda', isUrgent: false },
  'voting.opened': { group: 'voting', isUrgent: true },
  'voting.notOpened': { group: null, isUrgent: true },
  'speaking.next': { group: 'speaking', isUrgent: true },
  'speaking.floor': { group: 'speaking', isUrgent: true },
  'speaking.covered': { group: 'speaking', isUrgent: false },
  'speaking.rejected': { group: 'speaking', isUrgent: false },
  'proposal.amended': { group: 'proposals', isUrgent: false },
  'proposal.amendmentDecided': { group: 'proposals', isUrgent: false },
  'proposal.adopted': { group: 'proposals', isUrgent: false },
  'proposal.rejected': { group: 'proposals', isUrgent: false },
  'proposal.withdrawn': { group: 'proposals', isUrgent: false },
  'topic.changed': { group: 'topics', isUrgent: false },
  'topic.opened': { group: 'topics', isUrgent: false },
  'topic.closed': { group: 'topics', isUrgent: false },
  'topic.question': { group: 'topics', isUrgent: false },
  'topic.answer': { group: 'topics', isUrgent: false },
  // Without a group, because without an answer the vote of a whole organisation is lost.
  'delegation.proxyAsked': { group: null, isUrgent: false },
  'delegation.proxyAccepted': { group: null, isUrgent: false },
  'delegation.proxyDeclined': { group: null, isUrgent: false },
  'data.deletion': { group: null, isUrgent: false },
} as const satisfies Record<string, NotificationEventInfo>;

export type NotificationEvent = keyof typeof NOTIFICATION_EVENTS;
export const NotificationEventSchema = z.enum(
  Object.keys(NOTIFICATION_EVENTS) as [NotificationEvent, ...NotificationEvent[]],
);

export const NotificationSchema = z.object({
  id: z.string(),
  event: NotificationEventSchema,
  /** The name of the proposal, topic, vote or agenda item. */
  title: z.string(),
  /** Where to read more, within the app. */
  path: z.string(),
  /** How often it happened since the person last looked. */
  count: z.number().int().min(1),
  isRead: z.boolean(),
  createdAt: z.string(),
});
export type NotificationDto = z.infer<typeof NotificationSchema>;

export const NotificationListSchema = z.object({
  notifications: z.array(NotificationSchema),
  unreadCount: z.number().int().min(0),
});
export type NotificationListDto = z.infer<typeof NotificationListSchema>;

/** Without ids, everything is read. */
export const ReadNotificationsSchema = z.object({
  ids: z.array(z.string().min(1)).max(100).optional(),
});
export type ReadNotificationsInput = z.infer<typeof ReadNotificationsSchema>;

export const NotificationSettingsSchema = z.object({ muted: z.array(NotificationGroupSchema) });
export type NotificationSettingsDto = z.infer<typeof NotificationSettingsSchema>;

/** What people can follow. How the app finds each is in `core/notifications/follow-targets.ts`. */
export const FollowTargetTypeSchema = z.enum(['proposal', 'topic']);
export type FollowTargetType = z.infer<typeof FollowTargetTypeSchema>;

export const FollowSchema = z.object({ isFollowing: z.boolean() });
export type FollowDto = z.infer<typeof FollowSchema>;

const endpoint = z.url().max(2_000);

export const PushKeySchema = z.object({ publicKey: z.string() });
export type PushKeyDto = z.infer<typeof PushKeySchema>;

/** One phone or browser, by the address that its push service gave it. */
export const PushEndpointSchema = z.object({ endpoint });
export type PushEndpointInput = z.infer<typeof PushEndpointSchema>;

const base64url = (bytes: number) =>
  z
    .string()
    .max(200)
    .regex(/^[\w-]+$/)
    .refine((value) => Math.floor((value.length * 3) / 4) === bytes, 'Not a key of a browser');

export const AddPushDeviceSchema = z.object({
  endpoint,
  keys: z.object({ p256dh: base64url(65), auth: base64url(16) }),
});
export type AddPushDeviceInput = z.infer<typeof AddPushDeviceSchema>;

export const PushStatusSchema = z.object({ isOn: z.boolean() });
export type PushStatusDto = z.infer<typeof PushStatusSchema>;
