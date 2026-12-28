import {
  isEntityClosed,
  type PaginationQuery,
  type QuestionSort,
  type TopicSort,
} from '@ga-app/shared';
import { ATTACHMENT_INCLUDE } from '../../core/attachments.js';
import { searchCondition } from '../../core/db/search.js';
import { ensureFormerMember, FORMER_MEMBER_ID, USER_SUMMARY_SELECT } from '../../core/db/users.js';
import { paginate } from '../../core/pagination.js';
import { withPermissions } from '../../core/permissions/index.js';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';

const SUBJECT_INCLUDE = {
  user: { select: { ...USER_SUMMARY_SELECT, email: true, emailNotificationsEnabled: true } },
} satisfies Prisma.TopicSubjectInclude;

const TOPIC_INCLUDE = {
  category: { select: { name: true, color: true } },
  event: { select: { name: true } },
  subjects: { include: SUBJECT_INCLUDE, orderBy: { sortOrder: 'asc' } },
  _count: { select: { questions: true, liveMessages: { where: { type: 'QUESTION' } } } },
} satisfies Prisma.TopicInclude;

const authorSelect = { select: USER_SUMMARY_SELECT } as const;

const questionInclude = (viewerId: string) =>
  ({
    author: authorSelect,
    upvotes: { where: { userId: viewerId }, select: { userId: true } },
    answers: {
      include: {
        author: authorSelect,
        claps: { where: { userId: viewerId }, select: { userId: true } },
        _count: { select: { claps: true } },
      },
      orderBy: { createdAt: 'asc' },
    },
    _count: { select: { upvotes: true } },
  }) satisfies Prisma.QuestionInclude;

const LINKED_QUESTION = {
  select: {
    id: true,
    summary: true,
    topic: { select: { id: true, name: true, publishedSince: true } },
  },
} satisfies Prisma.QuestionDefaultArgs;

const messageInclude = (viewerId: string) =>
  ({
    author: authorSelect,
    answeredByQuestion: LINKED_QUESTION,
    upvotes: { where: { userId: viewerId }, select: { userId: true } },
    reports: { where: { reporterUserId: viewerId }, select: { id: true } },
    _count: { select: { upvotes: true } },
  }) satisfies Prisma.LiveMessageInclude;

const OVERVIEW_SELECT = {
  id: true,
  name: true,
  categoryId: true,
  category: { select: { name: true, color: true } },
  event: { select: { name: true } },
  subjects: { select: { name: true }, orderBy: { sortOrder: 'asc' } },
  questions: {
    select: {
      id: true,
      author: authorSelect,
      summary: true,
      text: true,
      createdAt: true,
      _count: { select: { upvotes: true } },
      answers: {
        select: { id: true, author: authorSelect, text: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      },
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.TopicSelect;

export type OverviewRow = Prisma.TopicGetPayload<{ select: typeof OVERVIEW_SELECT }>;
export type TopicRow = Prisma.TopicGetPayload<{ include: typeof TOPIC_INCLUDE }>;
export type SubjectRow = TopicRow['subjects'][number];
export type QuestionRow = Prisma.QuestionGetPayload<{
  include: ReturnType<typeof questionInclude>;
}>;
export type MessageRow = Prisma.LiveMessageGetPayload<{
  include: ReturnType<typeof messageInclude>;
}>;

const REPORT_INCLUDE = {
  reporter: authorSelect,
  question: LINKED_QUESTION,
} satisfies Prisma.LiveMessageReportInclude;
export type ReportRow = Prisma.LiveMessageReportGetPayload<{ include: typeof REPORT_INCLUDE }>;
export type LinkedQuestionRow = NonNullable<ReportRow['question']>;

const TOPIC_ORDER: Record<TopicSort, Prisma.TopicOrderByWithRelationInput[]> = {
  newest: [{ createdAt: 'desc' }, { id: 'desc' }],
  oldest: [{ createdAt: 'asc' }, { id: 'asc' }],
  name: [{ name: 'asc' }, { id: 'asc' }],
};

const QUESTION_ORDER: Record<QuestionSort, Prisma.QuestionOrderByWithRelationInput[]> = {
  activity: [{ updatedAt: 'desc' }, { id: 'desc' }],
  newest: [{ createdAt: 'desc' }, { id: 'desc' }],
  oldest: [{ createdAt: 'asc' }, { id: 'asc' }],
  upvotes: [{ upvotes: { _count: 'desc' } }, { createdAt: 'desc' }],
};

/** Two topics are stored once, in id order, which makes the link work in both directions. */
function relatedKey(a: string, b: string): { topicAId: string; topicBId: string } {
  return a < b ? { topicAId: a, topicBId: b } : { topicAId: b, topicBId: a };
}

export class TopicsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  // --- Topics ----------------------------------------------------------------------------------

  async searchTopicIds(search: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "topics" WHERE ${searchCondition(Prisma.sql`"name"`, search)}`;
    return rows.map((row) => row.id);
  }

  async listTopics(
    where: Prisma.TopicWhereInput,
    sort: TopicSort,
    page: PaginationQuery,
  ): Promise<{ rows: TopicRow[]; total: number }> {
    const [rows, total] = await Promise.all([
      this.prisma.topic.findMany({
        where,
        include: TOPIC_INCLUDE,
        orderBy: TOPIC_ORDER[sort],
        ...paginate(page),
      }),
      this.prisma.topic.count({ where }),
    ]);
    return { rows, total };
  }

  findTopic(id: string): Promise<TopicRow | null> {
    return this.prisma.topic.findUnique({ where: { id }, include: TOPIC_INCLUDE });
  }

  listAttachments(topicId: string) {
    return this.prisma.topicAttachment.findMany({
      where: { topicId },
      include: ATTACHMENT_INCLUDE,
      orderBy: { sortOrder: 'asc' },
    });
  }

  async createTopic(data: Prisma.TopicCreateInput): Promise<string> {
    return (await this.prisma.topic.create({ data, select: { id: true } })).id;
  }

  async updateTopic(id: string, data: Prisma.TopicUpdateInput): Promise<void> {
    await this.prisma.topic.update({ where: { id }, data, select: { id: true } });
  }

  /** Drafts point at topics and questions without a foreign key, so they are removed by hand. */
  async deleteTopic(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const questions = await tx.question.findMany({
        where: { topicId: id },
        select: { id: true },
      });
      await tx.userDraft.deleteMany({
        where: {
          OR: [
            { type: 'QUESTION', refId: id },
            { type: 'ANSWER', refId: { in: questions.map((question) => question.id) } },
          ],
        },
      });
      await tx.topic.delete({ where: { id } });
    });
  }

  /** Returns the topics that opened and are still open. A second run does not find them again. */
  async openPlanned(now: Date) {
    const opened = await this.prisma.topic.updateManyAndReturn({
      where: { willOpenAt: { lte: now } },
      data: { willOpenAt: null },
    });
    return opened.filter((topic) => !isEntityClosed(topic, now));
  }

  async closeExpired(now: Date): Promise<string[]> {
    const rows = await this.prisma.topic.updateManyAndReturn({
      where: { willCloseAt: { lte: now }, closedAt: null, archivedAt: null },
      data: { closedAt: now },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  /** Forgets who wrote the anonymous messages of topics that closed before `cutoff`. */
  async forgetAnonymousAuthors(cutoff: Date): Promise<number> {
    await ensureFormerMember(this.prisma);
    const { count } = await this.prisma.liveMessage.updateMany({
      where: {
        isAnonymous: true,
        authorUserId: { not: FORMER_MEMBER_ID },
        topic: {
          OR: [
            { closedAt: { lt: cutoff } },
            { willCloseAt: { lt: cutoff } },
            { archivedAt: { lt: cutoff } },
          ],
        },
      },
      data: { authorUserId: FORMER_MEMBER_ID },
    });
    return count;
  }

  async subjectUserIdsPublishedBetween(from: Date, to: Date): Promise<string[]> {
    const rows = await this.prisma.topicSubject.findMany({
      where: { userId: { not: null }, topic: { publishedSince: { gt: from, lte: to } } },
      select: { userId: true },
      distinct: ['userId'],
    });
    return rows.flatMap((row) => row.userId ?? []);
  }

  async listRelated(id: string, where: Prisma.TopicWhereInput): Promise<TopicRow[]> {
    return this.prisma.topic.findMany({
      where: {
        AND: [
          where,
          {
            OR: [
              { relatedTopicsA: { some: { topicBId: id } } },
              { relatedTopicsB: { some: { topicAId: id } } },
            ],
          },
        ],
      },
      include: TOPIC_INCLUDE,
      orderBy: { name: 'asc' },
    });
  }

  async linkTopics(a: string, b: string): Promise<void> {
    await this.prisma.relatedTopic.createMany({ data: [relatedKey(a, b)], skipDuplicates: true });
  }

  async unlinkTopics(a: string, b: string): Promise<void> {
    await this.prisma.relatedTopic.deleteMany({ where: relatedKey(a, b) });
  }

  // --- Lookups ---------------------------------------------------------------------------------

  async categoryAndEventExist(categoryId?: string, eventId?: string): Promise<boolean> {
    const [categories, events] = await Promise.all([
      categoryId ? this.prisma.category.count({ where: { id: categoryId } }) : 1,
      eventId ? this.prisma.gaEvent.count({ where: { id: eventId } }) : 1,
    ]);
    return categories > 0 && events > 0;
  }

  findUsers(ids: readonly string[]) {
    return this.prisma.user.findMany({
      where: { id: { in: [...ids] } },
      select: { ...USER_SUMMARY_SELECT, email: true },
    });
  }

  getDefaults() {
    return this.prisma.appConfiguration.findUnique({
      where: { id: 1 },
      select: { roleMapping: true, defaultLanguage: true },
    });
  }

  findApplication(id: string) {
    return this.prisma.application.findUnique({
      where: { id },
      include: {
        opportunity: { select: { id: true, name: true, expectedAttachments: true } },
        applicant: { select: USER_SUMMARY_SELECT },
        attachments: { include: { mediaFile: true }, orderBy: { expectedAttachmentName: 'asc' } },
      },
    });
  }

  async createMediaFiles(data: Prisma.MediaFileCreateManyInput[]): Promise<void> {
    await this.prisma.mediaFile.createMany({ data });
  }

  /**
   * With `approval` it approves the application in the same step. False when the application is no
   * longer the version in `application`, for example because somebody else made a topic of it.
   */
  async setPromotedTopic(
    application: { id: string; updatedAt: Date },
    topicId: string,
    approval: { reviewMessage: string; reviewedByUserId: string } | null,
  ): Promise<boolean> {
    const { count } = await this.prisma.application.updateMany({
      where: {
        id: application.id,
        updatedAt: application.updatedAt,
        promotedTopicId: null,
        status: approval ? 'PENDING' : 'APPROVED',
      },
      data: {
        promotedTopicId: topicId,
        ...(approval && {
          status: 'APPROVED',
          approvedAt: new Date(),
          reviewMessage: approval.reviewMessage || null,
          reviewedByUserId: approval.reviewedByUserId,
        }),
      },
    });
    return count > 0;
  }

  // --- Questions and answers -------------------------------------------------------------------

  async searchQuestionIds(topicId: string, search: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "questions"
      WHERE "topic_id" = ${topicId} AND ${searchCondition(Prisma.sql`"summary"`, search)}`;
    return rows.map((row) => row.id);
  }

  async listQuestions(
    where: Prisma.QuestionWhereInput,
    sort: QuestionSort,
    page: PaginationQuery | null,
    viewerId: string,
  ): Promise<{ rows: QuestionRow[]; total: number }> {
    const [rows, total] = await Promise.all([
      this.prisma.question.findMany({
        where,
        include: questionInclude(viewerId),
        orderBy: QUESTION_ORDER[sort],
        ...(page ? paginate(page) : {}),
      }),
      this.prisma.question.count({ where }),
    ]);
    return { rows, total };
  }

  listOverview(where: Prisma.TopicWhereInput): Promise<OverviewRow[]> {
    return this.prisma.topic.findMany({
      where: { ...where, type: 'STANDARD', questions: { some: {} } },
      select: OVERVIEW_SELECT,
      orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }, { id: 'asc' }],
    });
  }

  /**
   * Questions on published topics that share enough words with `words`, best match first. Words are
   * compared by stem and common ones ("what", "the") do not count. At least half of the words have
   * to match, and at least two when there are that many. Answered questions come first; after that
   * the same topic and the same event weigh a little more.
   */
  async findSimilarQuestionIds(
    words: readonly string[],
    from: { topicId: string; eventId: string },
    now: Date,
    limit: number,
  ): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      WITH words AS (
        SELECT DISTINCT plainto_tsquery('english', word) AS query
        FROM unnest(${[...words]}::text[]) AS word
        WHERE numnode(plainto_tsquery('english', word)) > 0
      ),
      total AS (SELECT count(*) AS words FROM words)
      SELECT q."id"
      FROM words
      JOIN "questions" q ON q."search_vector" @@ words.query
      JOIN "topics" t ON t."id" = q."topic_id"
      CROSS JOIN total
      WHERE t."type" = 'STANDARD' AND t."published_since" <= ${now}
      GROUP BY q."id", t."id", total.words
      HAVING count(*) * 2 >= total.words AND count(*) >= least(2, total.words)
      ORDER BY
        EXISTS (SELECT 1 FROM "answers" a WHERE a."question_id" = q."id") DESC,
        count(*)::float / total.words
          + CASE WHEN t."id" = ${from.topicId} THEN 0.3
                 WHEN t."event_id" = ${from.eventId} THEN 0.15
                 ELSE 0 END DESC,
        q."created_at" DESC
      LIMIT ${limit}`;
    return rows.map((row) => row.id);
  }

  findQuestionPreviews(ids: readonly string[]) {
    return this.prisma.question.findMany({
      where: { id: { in: [...ids] } },
      select: {
        id: true,
        summary: true,
        topic: { select: { id: true, name: true, event: { select: { name: true } } } },
        answers: { select: { text: true }, orderBy: { createdAt: 'asc' }, take: 1 },
      },
    });
  }

  findQuestion(topicId: string, id: string, viewerId: string): Promise<QuestionRow | null> {
    return this.prisma.question.findFirst({
      where: { id, topicId },
      include: questionInclude(viewerId),
    });
  }

  async createQuestion(data: Prisma.QuestionUncheckedCreateInput): Promise<string> {
    return (await this.prisma.question.create({ data, select: { id: true } })).id;
  }

  /** Changes a question only while it has no answers; false when somebody just answered it. */
  async updateUnanswered(id: string, data: { summary: string; text: string }): Promise<boolean> {
    const { count } = await this.prisma.question.updateMany({
      where: { id, answers: { none: {} } },
      data,
    });
    return count > 0;
  }

  async deleteUnanswered(id: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.question.deleteMany({ where: { id, answers: { none: {} } } });
      if (count > 0) await tx.userDraft.deleteMany({ where: { type: 'ANSWER', refId: id } });
      return count > 0;
    });
  }

  setQuestionUpvote(questionId: string, userId: string, upvoted: boolean) {
    return upvoted
      ? this.prisma.questionUpvote.createMany({
          data: [{ questionId, userId }],
          skipDuplicates: true,
        })
      : this.prisma.questionUpvote.deleteMany({ where: { questionId, userId } });
  }

  listQuestionUpvoters(questionId: string) {
    return this.prisma.user.findMany({
      where: { questionUpvotes: { some: { questionId } } },
      select: USER_SUMMARY_SELECT,
      orderBy: { firstName: 'asc' },
    });
  }

  /** Also bumps the question, so that sorting on activity shows it first. */
  async createAnswer(questionId: string, authorUserId: string, text: string): Promise<string> {
    const [answer] = await this.prisma.$transaction([
      this.prisma.answer.create({ data: { questionId, authorUserId, text }, select: { id: true } }),
      this.prisma.question.update({ where: { id: questionId }, data: { updatedAt: new Date() } }),
    ]);
    return answer.id;
  }

  findAnswer(questionId: string, id: string) {
    return this.prisma.answer.findFirst({ where: { id, questionId } });
  }

  async updateAnswer(id: string, text: string): Promise<void> {
    await this.prisma.answer.update({ where: { id }, data: { text } });
  }

  async deleteAnswer(id: string): Promise<void> {
    await this.prisma.answer.deleteMany({ where: { id } });
  }

  setAnswerClap(answerId: string, userId: string, clapped: boolean) {
    return clapped
      ? this.prisma.answerClap.createMany({ data: [{ answerId, userId }], skipDuplicates: true })
      : this.prisma.answerClap.deleteMany({ where: { answerId, userId } });
  }

  listAnswerClappers(answerId: string) {
    return this.prisma.user.findMany({
      where: { answerClaps: { some: { answerId } } },
      select: USER_SUMMARY_SELECT,
      orderBy: { firstName: 'asc' },
    });
  }

  // --- Live messages ---------------------------------------------------------------------------

  listMessages(topicId: string, viewerId: string): Promise<MessageRow[]> {
    return this.prisma.liveMessage.findMany({
      where: { topicId },
      include: messageInclude(viewerId),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  findMessage(topicId: string, id: string, viewerId: string): Promise<MessageRow | null> {
    return this.prisma.liveMessage.findFirst({
      where: { id, topicId },
      include: messageInclude(viewerId),
    });
  }

  createMessage(data: Prisma.LiveMessageUncheckedCreateInput): Promise<MessageRow> {
    return this.prisma.liveMessage.create({ data, include: messageInclude(data.authorUserId) });
  }

  async setMessageCompleted(id: string, completedAt: Date | null): Promise<void> {
    await this.prisma.liveMessage.updateMany({
      where: { id },
      data: { completedAt, answeredByQuestionId: null },
    });
  }

  async setAnsweredElsewhere(id: string, questionId: string | null, now: Date): Promise<void> {
    await this.prisma.liveMessage.updateMany({
      where: { id },
      data: { completedAt: now, answeredByQuestionId: questionId },
    });
  }

  isPublishedQuestion(id: string, now: Date): Promise<boolean> {
    return this.prisma.question
      .count({ where: { id, topic: { publishedSince: { lte: now } } } })
      .then((n) => n > 0);
  }

  /** False when this person reported this message before. */
  async createReport(data: Prisma.LiveMessageReportCreateManyInput): Promise<boolean> {
    const { count } = await this.prisma.liveMessageReport.createMany({
      data: [data],
      skipDuplicates: true,
    });
    return count > 0;
  }

  /** What moderators still have to look at. */
  listOpenReports(topicId: string): Promise<ReportRow[]> {
    return this.prisma.liveMessageReport.findMany({
      where: { dismissedAt: null, message: { topicId, completedAt: null } },
      include: REPORT_INCLUDE,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  findReport(topicId: string, id: string): Promise<ReportRow | null> {
    return this.prisma.liveMessageReport.findFirst({
      where: { id, message: { topicId } },
      include: REPORT_INCLUDE,
    });
  }

  async dismissReports(topicId: string, ids: readonly string[], now: Date): Promise<void> {
    await this.prisma.liveMessageReport.updateMany({
      where: { id: { in: [...ids] }, dismissedAt: null, message: { topicId } },
      data: { dismissedAt: now },
    });
  }

  async deleteMessage(id: string): Promise<void> {
    await this.prisma.liveMessage.deleteMany({ where: { id } });
  }

  /** Both or neither: a message must not disappear while its author can go on, or the reverse. */
  async deleteMessageAndBan(id: string, authorUserId: string, now: Date): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.liveMessage.deleteMany({ where: { id } }),
      this.prisma.user.updateMany({
        where: { id: authorUserId, isBanned: false },
        data: { isBanned: true, bannedAt: now },
      }),
    ]);
  }

  async isAdmin(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    return user !== null && (await withPermissions(this.prisma, user)).isAdmin;
  }

  setMessageUpvote(messageId: string, userId: string, upvoted: boolean) {
    return upvoted
      ? this.prisma.liveMessageUpvote.createMany({
          data: [{ messageId, userId }],
          skipDuplicates: true,
        })
      : this.prisma.liveMessageUpvote.deleteMany({ where: { messageId, userId } });
  }

  listMessageUpvoters(messageId: string) {
    return this.prisma.user.findMany({
      where: { liveMessageUpvotes: { some: { messageId } } },
      select: USER_SUMMARY_SELECT,
      orderBy: { firstName: 'asc' },
    });
  }

  // --- Drafts ----------------------------------------------------------------------------------

  listDrafts(userId: string, topicId: string | null, now: Date) {
    return this.prisma.$transaction(async (tx) => {
      const questions = topicId
        ? await tx.question.findMany({ where: { topicId }, select: { id: true } })
        : [];
      return tx.userDraft.findMany({
        where: {
          userId,
          expiresAt: { gt: now },
          ...(topicId
            ? {
                OR: [
                  { type: 'QUESTION', refId: topicId },
                  { type: 'ANSWER', refId: { in: questions.map((question) => question.id) } },
                ],
              }
            : {}),
        },
        orderBy: { updatedAt: 'desc' },
      });
    });
  }

  findDraft(id: string, userId: string) {
    return this.prisma.userDraft.findFirst({ where: { id, userId } });
  }

  createDraft(data: Prisma.UserDraftUncheckedCreateInput) {
    return this.prisma.userDraft.create({ data });
  }

  updateDraft(id: string, data: { summary: string | null; text: string; expiresAt: Date }) {
    return this.prisma.userDraft.update({ where: { id }, data });
  }

  async deleteDraft(id: string): Promise<void> {
    await this.prisma.userDraft.deleteMany({ where: { id } });
  }

  findQuestionTopicId(questionId: string): Promise<string | null> {
    return this.prisma.question
      .findUnique({ where: { id: questionId }, select: { topicId: true } })
      .then((question) => question?.topicId ?? null);
  }
}
