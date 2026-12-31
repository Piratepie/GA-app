import { isEntityClosed, type PaginationQuery, type TopicSort } from '@ga-app/shared';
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
  agendaItems: {
    where: { currentIn: { isNot: null } },
    select: { startedAt: true, minutes: true },
    take: 1,
  },
  _count: { select: { posts: { where: { kind: 'QUESTION' } } } },
} satisfies Prisma.TopicInclude;

const authorSelect = { select: USER_SUMMARY_SELECT } as const;

const ownReaction = (viewerId: string) =>
  ({ where: { userId: viewerId }, select: { userId: true } }) as const;

const postInclude = (viewerId: string) =>
  ({
    author: authorSelect,
    reactions: ownReaction(viewerId),
    _count: { select: { reactions: true } },
    answers: {
      include: {
        author: authorSelect,
        reactions: ownReaction(viewerId),
        _count: { select: { reactions: true } },
      },
      orderBy: { createdAt: 'asc' },
    },
    sameAs: {
      select: {
        id: true,
        summary: true,
        topic: { select: { id: true, name: true, publishedSince: true } },
      },
    },
  }) satisfies Prisma.PostInclude;

const OVERVIEW_SELECT = {
  id: true,
  name: true,
  categoryId: true,
  category: { select: { name: true, color: true } },
  event: { select: { name: true } },
  subjects: { select: { name: true }, orderBy: { sortOrder: 'asc' } },
  posts: {
    where: { kind: 'QUESTION' },
    select: {
      id: true,
      isAnonymous: true,
      author: authorSelect,
      summary: true,
      text: true,
      createdAt: true,
      _count: { select: { reactions: true } },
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
export type PostRow = Prisma.PostGetPayload<{ include: ReturnType<typeof postInclude> }>;

const TOPIC_ORDER: Record<TopicSort, Prisma.TopicOrderByWithRelationInput[]> = {
  newest: [{ createdAt: 'desc' }, { id: 'desc' }],
  oldest: [{ createdAt: 'asc' }, { id: 'asc' }],
  name: [{ name: 'asc' }, { id: 'asc' }],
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
      const questions = await tx.post.findMany({
        where: { topicId: id, kind: 'QUESTION' },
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

  /** Forgets who wrote the anonymous appreciations of topics that closed before `cutoff`. */
  async forgetAnonymousAuthors(cutoff: Date): Promise<number> {
    await ensureFormerMember(this.prisma);
    const { count } = await this.prisma.post.updateMany({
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
      select: { defaultLanguage: true },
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

  // --- Posts -------------------------------------------------------------------------------------

  async searchQuestionIds(topicId: string, search: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "posts"
      WHERE "topic_id" = ${topicId} AND "kind" = 'QUESTION' AND ${searchCondition(Prisma.sql`"summary"`, search)}`;
    return rows.map((row) => row.id);
  }

  /** Questions with their answers inside, and appreciations. With `ids` only those of them. */
  listPosts(topicId: string, viewerId: string, ids?: string[]): Promise<PostRow[]> {
    return this.prisma.post.findMany({
      where: {
        topicId,
        kind: { not: 'ANSWER' },
        ...(ids && { id: { in: ids } }),
      },
      include: postInclude(viewerId),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  findPost(topicId: string, id: string, viewerId: string): Promise<PostRow | null> {
    return this.prisma.post.findFirst({
      where: { id, topicId },
      include: postInclude(viewerId),
    });
  }

  /** A question of any topic that people can see. */
  findVisibleQuestion(id: string, now: Date) {
    return this.prisma.post.findFirst({
      where: { id, kind: 'QUESTION', topic: { publishedSince: { lte: now } } },
      select: { id: true, sameAsId: true },
    });
  }

  async createPost(data: Prisma.PostUncheckedCreateInput): Promise<string> {
    return (await this.prisma.post.create({ data, select: { id: true } })).id;
  }

  async updatePost(id: string, data: { text: string }): Promise<void> {
    await this.prisma.post.update({ where: { id }, data });
  }

  listOverview(where: Prisma.TopicWhereInput): Promise<OverviewRow[]> {
    return this.prisma.topic.findMany({
      where: { ...where, posts: { some: { kind: 'QUESTION' } } },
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
      JOIN "posts" q ON q."kind" = 'QUESTION' AND q."search_vector" @@ words.query
      JOIN "topics" t ON t."id" = q."topic_id"
      CROSS JOIN total
      WHERE t."published_since" <= ${now}
      GROUP BY q."id", t."id", total.words
      HAVING count(*) * 2 >= total.words AND count(*) >= least(2, total.words)
      ORDER BY
        EXISTS (SELECT 1 FROM "posts" a WHERE a."parent_id" = q."id") DESC,
        count(*)::float / total.words
          + CASE WHEN t."id" = ${from.topicId} THEN 0.3
                 WHEN t."event_id" = ${from.eventId} THEN 0.15
                 ELSE 0 END DESC,
        q."created_at" DESC
      LIMIT ${limit}`;
    return rows.map((row) => row.id);
  }

  findQuestionPreviews(ids: readonly string[]) {
    return this.prisma.post.findMany({
      where: { id: { in: [...ids] } },
      select: {
        id: true,
        summary: true,
        topic: { select: { id: true, name: true, event: { select: { name: true } } } },
        answers: { select: { text: true }, orderBy: { createdAt: 'asc' }, take: 1 },
      },
    });
  }

  /** Changes a question only while it has no answers; false when somebody just answered it. */
  async updateUnanswered(id: string, data: { summary: string; text: string }): Promise<boolean> {
    const { count } = await this.prisma.post.updateMany({
      where: { id, answers: { none: {} } },
      data,
    });
    return count > 0;
  }

  async deleteUnanswered(id: string): Promise<boolean> {
    const { count } = await this.prisma.post.deleteMany({ where: { id, answers: { none: {} } } });
    return count > 0;
  }

  /** With its answers, and with what people were still writing as an answer to it. */
  private deletionOf(id: string) {
    return [
      this.prisma.userDraft.deleteMany({ where: { type: 'ANSWER', refId: id } }),
      this.prisma.post.deleteMany({ where: { id } }),
    ];
  }

  async deletePost(id: string): Promise<void> {
    await this.prisma.$transaction(this.deletionOf(id));
  }

  setReaction(postId: string, userId: string, isOn: boolean) {
    return isOn
      ? this.prisma.reaction.createMany({ data: [{ postId, userId }], skipDuplicates: true })
      : this.prisma.reaction.deleteMany({ where: { postId, userId } });
  }

  listReactors(postId: string) {
    return this.prisma.user.findMany({
      where: { reactions: { some: { postId } } },
      select: USER_SUMMARY_SELECT,
      orderBy: { firstName: 'asc' },
    });
  }

  /** Either way it is no longer in front of the room, or a double. */
  async setCompleted(id: string, completedAt: Date | null): Promise<void> {
    await this.prisma.post.updateMany({
      where: { id },
      data: { completedAt, sameAsId: null, discussedAt: null },
    });
  }

  /** Returns the question that was discussed until now, if that is another one. */
  setDiscussed(topicId: string, id: string, discussedAt: Date | null): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      // One at a time, so that two people who press at once do not leave two questions in front.
      await tx.$queryRaw`SELECT id FROM topics WHERE id = ${topicId} FOR UPDATE`;
      const others = {
        topicId,
        kind: 'QUESTION' as const,
        discussedAt: { not: null },
        id: { not: id },
      };
      const previous = discussedAt && (await tx.post.findFirst({ where: others }));
      if (previous) await tx.post.updateMany({ where: others, data: { discussedAt: null } });
      await tx.post.updateMany({ where: { id }, data: { discussedAt } });
      return previous?.id ?? null;
    });
  }

  /** Completes a double question. What was a double of it now points at the same question. */
  async setDuplicate(id: string, sameAsId: string, now: Date): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.post.updateMany({ where: { sameAsId: id }, data: { sameAsId } }),
      this.prisma.post.updateMany({
        where: { id },
        data: { sameAsId, completedAt: now, discussedAt: null },
      }),
    ]);
  }

  /** Both or neither: a post must not disappear while its author can go on, or the reverse. */
  async deletePostAndBan(id: string, authorUserId: string, now: Date): Promise<void> {
    await this.prisma.$transaction([
      ...this.deletionOf(id),
      this.prisma.user.updateMany({
        where: { id: authorUserId, bannedAt: null },
        data: { bannedAt: now },
      }),
    ]);
  }

  async isAdmin(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    return user !== null && (await withPermissions(this.prisma, user)).isAdmin;
  }

  // --- Drafts ----------------------------------------------------------------------------------

  listDrafts(userId: string, topicId: string | null, now: Date) {
    return this.prisma.$transaction(async (tx) => {
      const questions = topicId
        ? await tx.post.findMany({ where: { topicId, kind: 'QUESTION' }, select: { id: true } })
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
    return this.prisma.post
      .findUnique({ where: { id: questionId, kind: 'QUESTION' }, select: { topicId: true } })
      .then((question) => question?.topicId ?? null);
  }
}
