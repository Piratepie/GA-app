import { z } from 'zod';
import { CategoryColorSchema } from './categories.js';

const isoDate = z.iso.datetime({ offset: true });
const eventId = z.string().min(1).nullable().optional();

export const CommunicationSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  brief: z.string(),
  date: z.string(),
  imageMediaId: z.string().nullable(),
  thumbnailUrl: z.string().nullable(),
  eventId: z.string().nullable(),
  eventName: z.string().nullable(),
  notifyScheduledAt: z.string().nullable(),
  notifiedAt: z.string().nullable(),
  archivedAt: z.string().nullable(),
});
export type CommunicationSummaryDto = z.infer<typeof CommunicationSummarySchema>;

export const CommunicationSchema = CommunicationSummarySchema.extend({
  /** Sanitised HTML. */
  content: z.string(),
  imageUrl: z.string().nullable(),
});
export type CommunicationDto = z.infer<typeof CommunicationSchema>;

export const CommunicationsListResponseSchema = z.object({
  communications: z.array(CommunicationSummarySchema),
  /** Years with communications, newest first. */
  years: z.array(z.number().int()),
});
export type CommunicationsListDto = z.infer<typeof CommunicationsListResponseSchema>;

export const SaveCommunicationSchema = z.object({
  name: z.string().trim().min(1).max(200),
  brief: z.string().trim().max(500).default(''),
  content: z.string().trim().min(1).max(200_000),
  date: isoDate,
  imageMediaId: z.string().min(1).nullable().optional(),
  eventId,
  /** When to e-mail everybody. `null` never does. */
  notifyScheduledAt: isoDate.nullable().optional(),
});
export type SaveCommunicationInput = z.infer<typeof SaveCommunicationSchema>;
export type SaveCommunicationPayload = z.input<typeof SaveCommunicationSchema>;

export const DeadlineSchema = z.object({
  id: z.string(),
  name: z.string(),
  at: z.string(),
  target: z.string(),
  action: z.string(),
  actionColor: CategoryColorSchema.nullable(),
  eventId: z.string().nullable(),
  eventName: z.string().nullable(),
  notifyScheduledAt: z.string().nullable(),
  notifiedAt: z.string().nullable(),
});
export type DeadlineDto = z.infer<typeof DeadlineSchema>;

export const DeadlinesListResponseSchema = z.object({
  deadlines: z.array(DeadlineSchema),
  /** Years with deadlines, newest first. */
  years: z.array(z.number().int()),
});
export type DeadlinesListDto = z.infer<typeof DeadlinesListResponseSchema>;

/** A deadline may lie in the past, so that a mistake can still be corrected afterwards. */
export const SaveDeadlineSchema = z.object({
  name: z.string().trim().min(1).max(200),
  at: isoDate,
  target: z.string().trim().max(200).default(''),
  action: z.string().trim().max(200).default(''),
  actionColor: CategoryColorSchema.nullable().optional(),
  eventId,
  notifyScheduledAt: isoDate.nullable().optional(),
});
export type SaveDeadlineInput = z.infer<typeof SaveDeadlineSchema>;
export type SaveDeadlinePayload = z.input<typeof SaveDeadlineSchema>;

export const UsefulLinkSchema = z.object({
  id: z.string(),
  name: z.string(),
  url: z.string(),
  eventId: z.string().nullable(),
  eventName: z.string().nullable(),
});
export type UsefulLinkDto = z.infer<typeof UsefulLinkSchema>;

export const UsefulLinksResponseSchema = z.object({ links: z.array(UsefulLinkSchema) });

export const SaveUsefulLinkSchema = z.object({
  name: z.string().trim().min(1).max(200),
  url: z.url({ protocol: /^https?$/ }).max(2_000),
  eventId,
});
export type SaveUsefulLinkInput = z.infer<typeof SaveUsefulLinkSchema>;

export const SwapUsefulLinksSchema = z.object({ otherLinkId: z.string().min(1) });
