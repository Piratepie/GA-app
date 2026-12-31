import { z } from 'zod';
import { CATEGORY_COLORS } from '../constants/index.js';
import { AttachmentInputSchema, AttachmentLinkSchema } from './attachments.js';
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
  acceptAnswersUntil: z.string().nullable(),
  /** Whether appreciations need a name. Questions always have one. */
  mustBeSigned: z.boolean(),
  appreciations: z.boolean(),
  /**
   * When the time is over: that of the agenda item it belongs to while the plenary is busy with it,
   * or else when the topic closes by itself.
   */
  endsAt: z.string().nullable(),
  /** The clock of the server, to count down to `endsAt`. */
  now: z.string(),
  attachments: z.array(AttachmentLinkSchema),
  /** What the current user can do right now. */
  canPost: z.boolean(),
  /** Needs the right to propose at this event as well. */
  canAskProcedural: z.boolean(),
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
  /** Without a moment to open: stays closed until somebody opens it, instead of opening at once. */
  opensByHand: z.boolean(),
  willCloseAt: isoDate.nullable(),
  acceptAnswersUntil: isoDate.nullable(),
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
  opensByHand: topicFields.opensByHand.default(false),
  willCloseAt: topicFields.willCloseAt.default(null),
  acceptAnswersUntil: topicFields.acceptAnswersUntil.default(null),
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

// --- Posts --------------------------------------------------------------------------------------

export const PostKindSchema = z.enum(['QUESTION', 'ANSWER', 'APPRECIATION']);
export type PostKind = z.infer<typeof PostKindSchema>;
export const PostKind = PostKindSchema.enum;

const postFields = {
  id: z.string(),
  topicId: z.string(),
  /** The question that an answer belongs to. */
  parentId: z.string().nullable(),
  kind: PostKindSchema,
  /** `null` for an anonymous appreciation, for administrators too. */
  author: UserSummarySchema.nullable(),
  /** Only a question has one. */
  summary: z.string().nullable(),
  text: z.string(),
  /** Upvotes on a question, claps for an answer, hearts for an appreciation. */
  numOfReactions: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
};
const viewerFields = { isOwn: z.boolean(), hasReacted: z.boolean() };

const questionFields = {
  /** About the procedure, such as to hold a vote. It goes before the other questions. */
  isProcedural: z.boolean(),
  /** The question the room is dealing with now. */
  isDiscussed: z.boolean(),
  completedAt: z.string().nullable(),
  /** The question that asks the same, in this topic or another, once this one was marked as double. */
  sameAs: z
    .object({
      id: z.string(),
      summary: z.string(),
      topic: z.object({ id: z.string(), name: z.string() }),
    })
    .nullable(),
};

/** Sent to every listener, so it contains nothing that depends on (or identifies) one user. */
export const PostEventSchema = z.object({
  ...postFields,
  ...questionFields,
  answers: z.array(z.object(postFields)),
});
export type PostEventDto = z.infer<typeof PostEventSchema>;

/** A question with its answers, an answer or an appreciation, as one person sees it. */
export const PostSchema = PostEventSchema.extend({
  ...viewerFields,
  answers: z.array(z.object({ ...postFields, ...viewerFields })),
});
export type PostDto = z.infer<typeof PostSchema>;
export type AnswerOfPost = PostDto['answers'][number];

export const PostsListSchema = z.object({ posts: z.array(PostSchema) });

const summary = z.string().trim().min(1, 'A summary is required').max(MAX_SUMMARY_LENGTH);
const longText = z.string().trim().max(10_000);
const answerText = longText.min(1, 'An answer is required');

export const PostInputSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('QUESTION'),
    summary,
    text: longText.default(''),
    isProcedural: z.boolean().default(false),
    /** Always refused, so that nobody who expects to be anonymous gets a name on a question. */
    anonymous: z.boolean().default(false),
  }),
  z.object({ kind: z.literal('ANSWER'), parentId: z.string().min(1), text: answerText }),
  z.object({
    kind: z.literal('APPRECIATION'),
    text: z.string().trim().min(1, 'A text is required').max(500),
    anonymous: z.boolean().default(false),
  }),
]);
export type PostInput = z.infer<typeof PostInputSchema>;
export type PostPayload = z.input<typeof PostInputSchema>;

/** A question needs its summary, an answer its text. An appreciation cannot change. */
export const EditPostSchema = z.object({ summary: summary.optional(), text: longText.default('') });
export type EditPostInput = z.infer<typeof EditPostSchema>;

/** Which question asks the same, in any topic that people can see. */
export const MarkDuplicateSchema = z.object({ postId: z.string().min(1) });

// --- Overview and similar questions -------------------------------------------------------------

/** Everything that was asked and answered, for reading and printing in one go. */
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
          /** `null` for an anonymous one, from when that was still possible. */
          author: UserSummarySchema.nullable(),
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
  /** The topic somebody is writing in. */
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
