import { z } from 'zod';
import { CATEGORY_COLORS } from '../constants/index.js';
import { AttachmentInputSchema, AttachmentLinkSchema } from './attachments.js';
import { UserRoleSchema } from './auth.js';
import { PaginationMetaSchema } from './common.js';
import { ReviewApplicationSchema } from './opportunities.js';
import { PublicationMomentSchema } from './publication.js';
import { UserSummarySchema } from './users.js';

export const MAX_SUMMARY_LENGTH = 100;

export const TopicTypeSchema = z.enum(['STANDARD', 'LIVE']);
export type TopicType = z.infer<typeof TopicTypeSchema>;
export const TopicType = TopicTypeSchema.enum;

export const SubjectTypeSchema = z.enum(['USER', 'SECTION', 'COUNTRY']);
export type SubjectType = z.infer<typeof SubjectTypeSchema>;
export const SubjectType = SubjectTypeSchema.enum;

export const TopicSubjectSchema = z.object({
  type: SubjectTypeSchema,
  userId: z.string().nullable(),
  name: z.string(),
  section: z.string().nullable(),
  country: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  /** Only filled in for administrators. */
  email: z.string().nullable(),
});
export type TopicSubjectDto = z.infer<typeof TopicSubjectSchema>;

export const TopicSummarySchema = z.object({
  id: z.string(),
  type: TopicTypeSchema,
  name: z.string(),
  categoryId: z.string(),
  category: z.object({ name: z.string(), color: z.enum(CATEGORY_COLORS) }),
  eventId: z.string(),
  event: z.object({ name: z.string() }),
  publishedSince: z.string().nullable(),
  /** Only while it still has to open; a topic is closed until then. */
  willOpenAt: z.string().nullable(),
  willCloseAt: z.string().nullable(),
  closedAt: z.string().nullable(),
  archivedAt: z.string().nullable(),
  shouldBeLiveAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  subjects: z.array(TopicSubjectSchema),
  numOfQuestions: z.number().int(),
  /** Computed with the server clock, so clients never compare timestamps themselves. */
  isDraft: z.boolean(),
  isClosed: z.boolean(),
});
export type TopicSummaryDto = z.infer<typeof TopicSummarySchema>;

export const TopicSchema = TopicSummarySchema.extend({
  /** Sanitised HTML. */
  content: z.string(),
  rolesAbleToInteract: z.array(UserRoleSchema),
  acceptAnswersUntil: z.string().nullable(),
  mustBeSigned: z.boolean(),
  appreciations: z.boolean(),
  attachments: z.array(AttachmentLinkSchema),
  /** What the current user can do right now. */
  canPost: z.boolean(),
  canReact: z.boolean(),
  canAnswer: z.boolean(),
});
export type TopicDto = z.infer<typeof TopicSchema>;

export const TopicSortSchema = z.enum(['newest', 'oldest', 'name']);
export type TopicSort = z.infer<typeof TopicSortSchema>;

export const TopicsListResponseSchema = PaginationMetaSchema.extend({
  topics: z.array(TopicSummarySchema),
});
export type TopicsListDto = z.infer<typeof TopicsListResponseSchema>;

const isoDate = z.iso.datetime({ offset: true });

export const TopicSubjectInputSchema = z
  .object({
    type: SubjectTypeSchema,
    userId: z
      .string()
      .trim()
      .max(140)
      .nullish()
      .transform((value) => value?.toLowerCase() || null),
    name: z.string().trim().max(200).default(''),
    email: z
      .union([z.email(), z.literal('')])
      .nullish()
      .transform((value) => value || null),
  })
  .refine((subject) => (subject.type === 'USER' ? subject.userId : subject.name), {
    message: 'A person needs a username; a section or country needs a name',
  });
export type TopicSubjectInput = z.infer<typeof TopicSubjectInputSchema>;

const topicFields = {
  name: z.string().trim().min(1, 'Topic name is required').max(200),
  content: z.string().max(200_000),
  categoryId: z.string().min(1),
  eventId: z.string().min(1),
  publishedSince: PublicationMomentSchema.nullable(),
  willOpenAt: isoDate.nullable(),
  willCloseAt: isoDate.nullable(),
  acceptAnswersUntil: isoDate.nullable(),
  rolesAbleToInteract: z.array(UserRoleSchema),
  mustBeSigned: z.boolean(),
  appreciations: z.boolean(),
  shouldBeLiveAt: isoDate.nullable(),
  subjects: z.array(TopicSubjectInputSchema).max(50),
  attachments: z.array(AttachmentInputSchema).max(50),
};

export const CreateTopicSchema = z.object({
  type: TopicTypeSchema,
  name: topicFields.name,
  content: topicFields.content.default(''),
  categoryId: topicFields.categoryId,
  eventId: topicFields.eventId,
  publishedSince: topicFields.publishedSince.default(null),
  willOpenAt: topicFields.willOpenAt.default(null),
  willCloseAt: topicFields.willCloseAt.default(null),
  acceptAnswersUntil: topicFields.acceptAnswersUntil.default(null),
  rolesAbleToInteract: topicFields.rolesAbleToInteract.default([]),
  mustBeSigned: topicFields.mustBeSigned.default(true),
  appreciations: topicFields.appreciations.default(false),
  shouldBeLiveAt: topicFields.shouldBeLiveAt.default(null),
  subjects: topicFields.subjects.default([]),
  attachments: topicFields.attachments.default([]),
});
export type CreateTopicInput = z.infer<typeof CreateTopicSchema>;
export type CreateTopicPayload = z.input<typeof CreateTopicSchema>;

/** `type` cannot change after creation and is therefore not part of this schema. */
export const UpdateTopicSchema = z.object(topicFields).partial();
export type UpdateTopicInput = z.infer<typeof UpdateTopicSchema>;
export type UpdateTopicPayload = z.input<typeof UpdateTopicSchema>;

export const TopicFromApplicationSchema = z.object({
  applicationId: z.string().min(1),
  categoryId: z.string().min(1),
  eventId: z.string().min(1),
  /** The files of the application that members may see. */
  publicFileIds: z.array(z.string().min(1)).max(20),
  /** Also approves an application that nobody has reviewed yet, once the topic is there. */
  approval: ReviewApplicationSchema.optional(),
});
export type TopicFromApplicationInput = z.infer<typeof TopicFromApplicationSchema>;

export const RelatedTopicsResponseSchema = z.object({ related: z.array(TopicSummarySchema) });

// --- Questions and answers ----------------------------------------------------------------------

export const AnswerSchema = z.object({
  id: z.string(),
  questionId: z.string(),
  author: UserSummarySchema,
  text: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  numOfClaps: z.number().int(),
  hasClapped: z.boolean(),
  isOwn: z.boolean(),
});
export type AnswerDto = z.infer<typeof AnswerSchema>;

export const QuestionSchema = z.object({
  id: z.string(),
  topicId: z.string(),
  author: UserSummarySchema,
  summary: z.string(),
  text: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  numOfUpvotes: z.number().int(),
  hasUpvoted: z.boolean(),
  /** Claps on all answers together. */
  numOfClaps: z.number().int(),
  answers: z.array(AnswerSchema),
  isOwn: z.boolean(),
  canEdit: z.boolean(),
});
export type QuestionDto = z.infer<typeof QuestionSchema>;

export const QuestionSortSchema = z.enum(['activity', 'newest', 'oldest', 'upvotes']);
export type QuestionSort = z.infer<typeof QuestionSortSchema>;

export const QuestionsListResponseSchema = PaginationMetaSchema.extend({
  questions: z.array(QuestionSchema),
});
export type QuestionsListDto = z.infer<typeof QuestionsListResponseSchema>;

const summary = z.string().trim().min(1, 'A summary is required').max(MAX_SUMMARY_LENGTH);
const longText = z.string().trim().max(10_000);

export const QuestionInputSchema = z.object({ summary, text: longText.default('') });
export type QuestionInput = z.infer<typeof QuestionInputSchema>;

export const AnswerInputSchema = z.object({ text: longText.min(1, 'An answer is required') });

// --- Overview and similar questions -------------------------------------------------------------

/** Everything that was asked and answered in writing, for reading and printing in one go. */
export const QaOverviewSchema = z.object({
  topics: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      categoryId: z.string(),
      category: TopicSummarySchema.shape.category,
      event: TopicSummarySchema.shape.event,
      subjects: z.array(z.string()),
      questions: z.array(
        z.object({
          id: z.string(),
          author: UserSummarySchema,
          summary: z.string(),
          text: z.string(),
          createdAt: z.string(),
          numOfUpvotes: z.number().int(),
          answers: z.array(
            z.object({
              id: z.string(),
              author: UserSummarySchema,
              text: z.string(),
              createdAt: z.string(),
            }),
          ),
        }),
      ),
    }),
  ),
});
export type QaOverviewDto = z.infer<typeof QaOverviewSchema>;
export type QaOverviewTopicDto = QaOverviewDto['topics'][number];
export type QaOverviewQuestionDto = QaOverviewTopicDto['questions'][number];

export const SimilarQuestionsInputSchema = z.object({
  /** The topic somebody is writing in, STANDARD or LIVE. */
  topicId: z.string().min(1),
  text: z.string().trim().min(1).max(MAX_SUMMARY_LENGTH),
});
export type SimilarQuestionsInput = z.infer<typeof SimilarQuestionsInputSchema>;

export const SimilarQuestionSchema = z.object({
  id: z.string(),
  summary: z.string(),
  topic: z.object({ id: z.string(), name: z.string() }),
  event: z.object({ name: z.string() }),
  /** The start of the first answer, or `null` while nobody has answered. */
  answer: z.string().nullable(),
});
export type SimilarQuestionDto = z.infer<typeof SimilarQuestionSchema>;

export const SimilarQuestionsResponseSchema = z.object({
  questions: z.array(SimilarQuestionSchema),
});

// --- Live messages ------------------------------------------------------------------------------

export const LiveMessageTypeSchema = z.enum(['QUESTION', 'APPRECIATION']);
export type LiveMessageType = z.infer<typeof LiveMessageTypeSchema>;
export const LiveMessageType = LiveMessageTypeSchema.enum;

const ReportedQuestionSchema = z.object({
  id: z.string(),
  summary: z.string(),
  topic: z.object({ id: z.string(), name: z.string() }),
});

/** Sent to every listener, so it contains nothing that depends on (or identifies) one user. */
export const LiveMessageEventSchema = z.object({
  id: z.string(),
  topicId: z.string(),
  type: LiveMessageTypeSchema,
  summary: z.string().nullable(),
  text: z.string(),
  isAnonymous: z.boolean(),
  /** `null` for anonymous messages, for administrators too. */
  author: UserSummarySchema.nullable(),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
  numOfUpvotes: z.number().int(),
  /** The written question that has the answer, once a moderator confirmed that. */
  answeredIn: ReportedQuestionSchema.nullable(),
});
export type LiveMessageEventDto = z.infer<typeof LiveMessageEventSchema>;

export const LiveMessageSchema = LiveMessageEventSchema.extend({
  isOwn: z.boolean(),
  hasUpvoted: z.boolean(),
  /** Whether the current user reported that this question was already answered elsewhere. */
  hasReported: z.boolean(),
});
export type LiveMessageDto = z.infer<typeof LiveMessageSchema>;

export const LiveMessagesResponseSchema = z.object({ messages: z.array(LiveMessageSchema) });

export const CreateLiveMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('QUESTION'),
    summary,
    text: longText.default(''),
    anonymous: z.boolean().default(false),
  }),
  z.object({
    type: z.literal('APPRECIATION'),
    text: z.string().trim().min(1, 'A text is required').max(500),
    anonymous: z.boolean().default(false),
  }),
]);
export type CreateLiveMessageInput = z.infer<typeof CreateLiveMessageSchema>;

export const MAX_REPORT_NOTE_LENGTH = 300;

/** Says where a live question was already answered: a written question, a description, or both. */
export const ReportAnsweredSchema = z
  .object({
    questionId: z.string().min(1).optional(),
    note: z.string().trim().max(MAX_REPORT_NOTE_LENGTH).default(''),
  })
  .refine((input) => input.questionId || input.note, {
    message: 'Say where it was answered',
    path: ['note'],
  });
export type ReportAnsweredInput = z.input<typeof ReportAnsweredSchema>;

export const LiveMessageReportSchema = z.object({
  id: z.string(),
  messageId: z.string(),
  reporter: UserSummarySchema,
  question: ReportedQuestionSchema.nullable(),
  note: z.string(),
  createdAt: z.string(),
});
export type LiveMessageReportDto = z.infer<typeof LiveMessageReportSchema>;

export const LiveMessageReportsResponseSchema = z.object({
  reports: z.array(LiveMessageReportSchema),
});

/** Only the reports that the moderator saw, so that a newer one is not closed unread. */
export const DismissReportsSchema = z.object({
  reportIds: z.array(z.string().min(1)).min(1).max(500),
});

// --- Drafts -------------------------------------------------------------------------------------

export const DraftTypeSchema = z.enum(['QUESTION', 'ANSWER']);
export type DraftType = z.infer<typeof DraftTypeSchema>;
export const DraftType = DraftTypeSchema.enum;

export const DraftSchema = z.object({
  id: z.string(),
  type: DraftTypeSchema,
  /** The topic of a question draft, or the question of an answer draft. */
  refId: z.string(),
  summary: z.string().nullable(),
  text: z.string(),
  expiresAt: z.string(),
  updatedAt: z.string(),
});
export type DraftDto = z.infer<typeof DraftSchema>;

export const DraftsResponseSchema = z.object({ drafts: z.array(DraftSchema) });

const draftFields = {
  summary: z.string().trim().max(MAX_SUMMARY_LENGTH).nullable().default(null),
  text: longText.default(''),
};
export const CreateDraftSchema = z.object({
  type: DraftTypeSchema,
  refId: z.string().min(1),
  ...draftFields,
});
export type CreateDraftInput = z.infer<typeof CreateDraftSchema>;
export const UpdateDraftSchema = z.object(draftFields);
export type UpdateDraftInput = z.infer<typeof UpdateDraftSchema>;
