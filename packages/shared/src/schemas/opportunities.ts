import { z } from 'zod';
import { AttachmentInputSchema, AttachmentLinkSchema } from './attachments.js';
import { PaginationMetaSchema } from './common.js';
import { PublicationMomentSchema } from './publication.js';
import { UserSummarySchema } from './users.js';

export const ApplicationStatusSchema = z.enum(['PENDING', 'APPROVED', 'REJECTED']);
export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;
export const ApplicationStatus = ApplicationStatusSchema.enum;

export const ExpectedAttachmentSchema = z.object({
  name: z.string().trim().min(1).max(100),
  required: z.boolean().default(false),
  /** May be shown to all members in a Q&A topic. Private when nobody said so. */
  isPublic: z.boolean().default(false),
  sortOrder: z.number().int().min(0).default(0),
});
export type ExpectedAttachment = z.infer<typeof ExpectedAttachmentSchema>;

export const OpportunitySummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  publishedSince: z.string().nullable(),
  /** Only while it still has to open; it is closed until then. */
  willOpenAt: z.string().nullable(),
  willCloseAt: z.string().nullable(),
  closedAt: z.string().nullable(),
  archivedAt: z.string().nullable(),
  yearOfCreation: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
  isDraft: z.boolean(),
  isClosed: z.boolean(),
  /** The current user may edit it and review its applications. */
  canManage: z.boolean(),
  /** Status of the user's own application, if any. */
  myApplicationStatus: ApplicationStatusSchema.nullable(),
  /** Only filled in for managers. */
  numOfApplications: z.number().int().optional(),
});
export type OpportunitySummaryDto = z.infer<typeof OpportunitySummarySchema>;

export const OpportunitySchema = OpportunitySummarySchema.extend({
  /** Sanitised HTML. */
  content: z.string(),
  contactEmail: z.string().nullable(),
  attachments: z.array(AttachmentLinkSchema),
  expectedAttachments: z.array(ExpectedAttachmentSchema),
  /** Only filled in for managers. */
  additionalManagers: z.array(UserSummarySchema),
  /** May also create, duplicate and delete opportunities, and choose additional managers. */
  canAdminister: z.boolean(),
});
export type OpportunityDto = z.infer<typeof OpportunitySchema>;

export const OpportunitiesListResponseSchema = PaginationMetaSchema.extend({
  opportunities: z.array(OpportunitySummarySchema),
  /** Years that have archived opportunities, newest first. */
  archivedYears: z.array(z.number().int()),
});
export type OpportunitiesListDto = z.infer<typeof OpportunitiesListResponseSchema>;

const isoDate = z.iso.datetime({ offset: true });

const opportunityFields = {
  name: z.string().trim().min(1, 'A name is required').max(200),
  content: z.string().max(200_000),
  contactEmail: z
    .union([z.email(), z.literal('')])
    .nullable()
    .transform((value) => value || null),
  publishedSince: PublicationMomentSchema.nullable(),
  willOpenAt: isoDate.nullable(),
  willCloseAt: isoDate.nullable(),
  attachments: z.array(AttachmentInputSchema).max(50),
  expectedAttachments: z
    .array(ExpectedAttachmentSchema)
    .max(20)
    .refine(
      (list) => new Set(list.map((item) => item.name.toLowerCase())).size === list.length,
      'Every requested document needs a different name',
    ),
  additionalManagersIds: z.array(z.string().trim().toLowerCase().min(1).max(140)).max(50),
};

export const CreateOpportunitySchema = z.object({
  name: opportunityFields.name,
  content: opportunityFields.content.default(''),
  contactEmail: opportunityFields.contactEmail.default(null),
  publishedSince: opportunityFields.publishedSince.default(null),
  willOpenAt: opportunityFields.willOpenAt.default(null),
  willCloseAt: opportunityFields.willCloseAt.default(null),
  attachments: opportunityFields.attachments.default([]),
  expectedAttachments: opportunityFields.expectedAttachments.default([]),
  /** One less than when editing, because whoever opens the call can become a manager too. */
  additionalManagersIds: opportunityFields.additionalManagersIds.max(49).default([]),
});
export type CreateOpportunityInput = z.infer<typeof CreateOpportunitySchema>;
export type CreateOpportunityPayload = z.input<typeof CreateOpportunitySchema>;

export const UpdateOpportunitySchema = z.object(opportunityFields).partial();
export type UpdateOpportunityInput = z.infer<typeof UpdateOpportunitySchema>;
export type UpdateOpportunityPayload = z.input<typeof UpdateOpportunitySchema>;

// --- Applications -------------------------------------------------------------------------------

export const ApplicationAttachmentSchema = z.object({
  expectedAttachmentName: z.string(),
  mediaFileId: z.string(),
  originalName: z.string(),
  url: z.string(),
  /** May go into a Q&A topic. */
  isPublic: z.boolean(),
});
export type ApplicationAttachmentDto = z.infer<typeof ApplicationAttachmentSchema>;

export const ApplicationSchema = z.object({
  id: z.string(),
  opportunityId: z.string(),
  applicant: UserSummarySchema,
  motivation: z.string(),
  status: ApplicationStatusSchema,
  approvedAt: z.string().nullable(),
  rejectedAt: z.string().nullable(),
  reviewMessage: z.string().nullable(),
  /** The topic made from this application; only filled in for managers. */
  promotedTopicId: z.string().nullable(),
  attachments: z.array(ApplicationAttachmentSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
  isOwn: z.boolean(),
});
export type ApplicationDto = z.infer<typeof ApplicationSchema>;

export const ApplicationsResponseSchema = z.object({ applications: z.array(ApplicationSchema) });

const motivation = z.string().trim().min(1, 'A motivation is required').max(20_000);
const applicationAttachments = z
  .array(
    z.object({
      expectedAttachmentName: z.string().trim().min(1).max(100),
      mediaFileId: z.string().min(1),
      /** The form told the applicant that this document can become public. */
      isPublic: z.boolean().default(false),
    }),
  )
  .max(20)
  .refine(
    (list) => new Set(list.map((item) => item.expectedAttachmentName)).size === list.length,
    'Only one file per requested document',
  );

export const CreateApplicationSchema = z.object({
  motivation,
  attachments: applicationAttachments.default([]),
});
export type CreateApplicationInput = z.infer<typeof CreateApplicationSchema>;

/** Leaving out `attachments` keeps the files that were handed in before. */
export const UpdateApplicationSchema = z.object({
  motivation,
  attachments: applicationAttachments.optional(),
});
export type UpdateApplicationInput = z.infer<typeof UpdateApplicationSchema>;

export const ReviewApplicationSchema = z.object({
  reviewMessage: z.string().trim().max(5_000).default(''),
});
