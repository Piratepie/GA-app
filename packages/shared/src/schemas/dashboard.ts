import { z } from 'zod';
import { PaginationMetaSchema, PaginationQuerySchema } from './common.js';
import { PublicationMomentSchema } from './publication.js';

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
  /** Who signs the article: a person or a team. */
  authorName: z.string(),
  /** Stays above the other articles. */
  isPinned: z.boolean(),
  /** Drafts and scheduled articles are only for those who manage the news. */
  isDraft: z.boolean(),
  isScheduled: z.boolean(),
});
export type CommunicationSummaryDto = z.infer<typeof CommunicationSummarySchema>;

export const CommunicationSchema = CommunicationSummarySchema.extend({
  /** Sanitised HTML. */
  content: z.string(),
  imageUrl: z.string().nullable(),
});
export type CommunicationDto = z.infer<typeof CommunicationSchema>;

export const CommunicationsQuerySchema = PaginationQuerySchema.extend({
  /** Everything of this year, archived articles included. Left out: what is not archived. */
  year: z.coerce.number().int().min(2000).max(3000).optional(),
  search: z.string().trim().max(200).optional(),
  eventId: z.string().min(1).optional(),
});
export type CommunicationsQuery = z.infer<typeof CommunicationsQuerySchema>;

export const CommunicationsListResponseSchema = PaginationMetaSchema.extend({
  communications: z.array(CommunicationSummarySchema),
  /** Years with communications, newest first. */
  years: z.array(z.number().int()),
});
export type CommunicationsListDto = z.infer<typeof CommunicationsListResponseSchema>;

export const SaveCommunicationSchema = z.object({
  name: z.string().trim().min(1).max(200),
  brief: z.string().trim().max(500).default(''),
  content: z.string().trim().min(1).max(200_000),
  /** With a later date the article waits until then. */
  date: PublicationMomentSchema,
  imageMediaId: z.string().min(1).nullable().optional(),
  eventId,
  /** When to e-mail everybody, but never before members can read it. `null` never does. */
  notifyScheduledAt: isoDate.nullable().optional(),
  authorName: z.string().trim().max(140).default(''),
  isPinned: z.boolean().default(false),
  isDraft: z.boolean().default(false),
});
export type SaveCommunicationInput = z.infer<typeof SaveCommunicationSchema>;
export type SaveCommunicationPayload = z.input<typeof SaveCommunicationSchema>;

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
