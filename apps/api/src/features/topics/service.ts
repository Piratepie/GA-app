import {
  type CreateTopicInput,
  canAnswerQuestion,
  canUserInteract,
  isEntityClosed,
  isEntityDraft,
  type NotificationEvent,
  type PaginationQuery,
  type TopicDto,
  type TopicSort,
  type TopicSubjectInput,
  type TopicSummaryDto,
  type TopicsListDto,
  type UpdateTopicInput,
} from '@ga-app/shared';
import {
  assertPublicAttachments,
  buildAttachments,
  toAttachmentDto,
} from '../../core/attachments.js';
import { iso, toDate } from '../../core/dates.js';
import { ensureUserStubs, fullName, nameUserStubs } from '../../core/db/users.js';
import { mayAskProcedural } from '../../core/delegations.js';
import { badRequest, conflict, notFound } from '../../core/errors.js';
import { sanitizeRichText } from '../../core/html.js';
import { planJob } from '../../core/jobs/plan.js';
import { paginationMeta } from '../../core/pagination.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import { assertOpensBeforeClosing, planOpening } from '../../core/planned-opening.js';
import { realtimeChannels } from '../../core/realtime/hub.js';
import type { Prisma, Topic } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import { type Actor, topicEnd, toSummaryDto } from './mappers.js';
import type { TopicRow, TopicsRepository } from './repository.js';

export const TOPICS_SWEEP_JOB = 'topics-sweep';

export interface TopicFilter {
  archived: boolean;
  search?: string;
  categoryId?: string;
  eventId?: string;
  type?: 'STANDARD' | 'LIVE';
}

export class TopicsService {
  constructor(
    private readonly repo: TopicsRepository,
    private readonly deps: AppDeps,
  ) {}

  // --- Reading ---------------------------------------------------------------------------------

  private visibleTo(actor: Actor): Prisma.TopicWhereInput {
    return actor.permissions.has('topics.manage') ? {} : { publishedSince: { lte: new Date() } };
  }

  async list(
    actor: Actor,
    filter: TopicFilter,
    sort: TopicSort,
    page: PaginationQuery,
  ): Promise<TopicsListDto> {
    const search = filter.search?.trim();
    const { rows, total } = await this.repo.listTopics(
      {
        ...this.visibleTo(actor),
        archivedAt: filter.archived ? { not: null } : null,
        ...(filter.categoryId ? { categoryId: filter.categoryId } : {}),
        ...(filter.eventId ? { eventId: filter.eventId } : {}),
        ...(filter.type ? { type: filter.type } : {}),
        ...(search ? { id: { in: await this.repo.searchTopicIds(search) } } : {}),
      },
      sort,
      page,
    );
    const now = new Date();
    return {
      topics: rows.map((row) => toSummaryDto(row, actor, now)),
      ...paginationMeta(page, total),
    };
  }

  /** Loads a topic the actor may see; drafts look like they do not exist to everyone else. */
  async requireVisible(id: string, actor: Actor): Promise<TopicRow> {
    const topic = await this.repo.findTopic(id);
    if (!topic || (!actor.permissions.has('topics.manage') && isEntityDraft(topic))) {
      throw notFound('TOPIC_NOT_FOUND', 'Topic not found');
    }
    return topic;
  }

  async get(id: string, actor: Actor): Promise<TopicDto> {
    const topic = await this.requireVisible(id, actor);
    const attachments = await this.repo.listAttachments(id);
    const now = new Date();
    return {
      ...toSummaryDto(topic, actor, now),
      content: topic.content,
      acceptAnswersUntil: iso(topic.acceptAnswersUntil),
      mustBeSigned: topic.mustBeSigned,
      appreciations: topic.appreciations,
      endsAt: iso(topicEnd(topic)),
      now: iso(now),
      attachments: attachments.map(toAttachmentDto),
      canPost: canPost(topic, actor, now),
      canAskProcedural: await this.canAskProcedural(topic, actor, now),
      canReact: canReact(topic, actor, now),
      canAnswer: canAnswer(topic, actor, now),
    };
  }

  /** By whoever may propose at the event. Always possible, so also while the topic is closed. */
  async canAskProcedural(topic: TopicRow, actor: Actor, now: Date): Promise<boolean> {
    return (
      canReact(topic, actor, now) &&
      (await mayAskProcedural(this.deps.prisma, topic.eventId, actor))
    );
  }

  async view(id: string, user: CurrentUser): Promise<TopicDto> {
    const topic = await this.get(id, user);
    await this.deps.statistics.recordRead('TOPICS', id, user);
    return topic;
  }

  // --- Editing ---------------------------------------------------------------------------------

  async create(input: CreateTopicInput, actor: Actor): Promise<TopicDto> {
    assertHasSubjects(input.subjects);
    assertDates(input.willCloseAt, input.acceptAnswersUntil);
    const plan = planOpening(toDate(input.willOpenAt), null, {
      opensByHand: input.opensByHand,
    });
    assertOpensBeforeClosing(plan.willOpenAt ?? null, toDate(input.willCloseAt) ?? null);
    await this.assertCategoryAndEvent(input.categoryId, input.eventId);
    await assertPublicAttachments(this.deps.prisma, input.attachments);

    const { subjects, attachments, categoryId, eventId, opensByHand, ...fields } = input;
    const id = await this.repo.createTopic({
      ...fields,
      content: sanitizeRichText(input.content),
      publishedSince: toDate(input.publishedSince),
      willCloseAt: toDate(input.willCloseAt),
      acceptAnswersUntil: toDate(input.acceptAnswersUntil),
      shouldBeLiveAt: toDate(input.shouldBeLiveAt),
      closedAt: opensByHand ? new Date() : null,
      ...plan,
      category: { connect: { id: categoryId } },
      event: { connect: { id: eventId } },
      subjects: { create: await this.buildSubjects(subjects) },
      attachments: { create: buildAttachments(attachments) },
    });
    await planJob(this.deps, TOPICS_SWEEP_JOB, plan.willOpenAt);
    return this.afterChange(id, actor);
  }

  async update(id: string, input: UpdateTopicInput, actor: Actor): Promise<TopicDto> {
    const topic = await this.requireVisible(id, actor);
    if (input.subjects) assertHasSubjects(input.subjects);
    assertDates(
      input.willCloseAt === undefined ? iso(topic.willCloseAt) : input.willCloseAt,
      input.acceptAnswersUntil === undefined
        ? iso(topic.acceptAnswersUntil)
        : input.acceptAnswersUntil,
    );
    const plan = planOpening(toDate(input.willOpenAt), topic, {
      opensByHand: input.opensByHand ?? false,
    });
    const willOpen = plan.willOpenAt === undefined ? topic.willOpenAt : plan.willOpenAt;
    // Once people could read it, opening and closing are steps of their own.
    if (input.opensByHand !== undefined && isEntityDraft(topic) && !willOpen) {
      plan.closedAt = input.opensByHand ? (topic.closedAt ?? new Date()) : null;
    }
    const willCloseAt = toDate(input.willCloseAt);
    assertOpensBeforeClosing(willOpen, willCloseAt === undefined ? topic.willCloseAt : willCloseAt);
    await this.assertCategoryAndEvent(input.categoryId, input.eventId);
    if (input.attachments) await assertPublicAttachments(this.deps.prisma, input.attachments);
    const before = await this.readable(topic);

    const {
      subjects,
      attachments,
      categoryId,
      eventId,
      willOpenAt: _planned,
      opensByHand: _byHand,
      ...fields
    } = input;
    await this.repo.updateTopic(id, {
      ...fields,
      ...(input.content === undefined ? {} : { content: sanitizeRichText(input.content) }),
      publishedSince: toDate(input.publishedSince),
      ...plan,
      willCloseAt,
      acceptAnswersUntil: toDate(input.acceptAnswersUntil),
      shouldBeLiveAt: toDate(input.shouldBeLiveAt),
      ...(categoryId ? { category: { connect: { id: categoryId } } } : {}),
      ...(eventId ? { event: { connect: { id: eventId } } } : {}),
      ...(subjects
        ? { subjects: { deleteMany: {}, create: await this.buildSubjects(subjects) } }
        : {}),
      ...(attachments
        ? { attachments: { deleteMany: {}, create: buildAttachments(attachments) } }
        : {}),
    });
    await planJob(this.deps, TOPICS_SWEEP_JOB, plan.willOpenAt);
    const changed = await this.requireVisible(id, actor);
    if ((await this.readable(changed)) !== before) {
      await this.notifyFollowers(changed, 'topic.changed', actor);
    }
    return this.afterChange(id, actor);
  }

  async close(id: string, actor: Actor): Promise<TopicDto> {
    const topic = await this.requireVisible(id, actor);
    await this.repo.updateTopic(id, {
      willOpenAt: null,
      closedAt: topic.closedAt ?? new Date(),
    });
    if (!isEntityClosed(topic)) await this.notifyFollowers(topic, 'topic.closed', actor);
    return this.afterChange(id, actor);
  }

  /** A closing time in the past would close the topic again at once, so opening clears it. */
  async open(id: string, actor: Actor): Promise<TopicDto> {
    const topic = await this.requireVisible(id, actor);
    if (topic.archivedAt) throw conflict('TOPIC_ARCHIVED', 'Unarchive the topic before opening it');
    const now = new Date();
    const isPast = topic.willCloseAt !== null && topic.willCloseAt <= now;
    // Opened by itself a moment ago, and the job has not announced it yet
    const isUnannounced = topic.willOpenAt !== null && topic.willOpenAt <= now;
    await this.repo.updateTopic(id, {
      willOpenAt: null,
      closedAt: null,
      ...(isPast ? { willCloseAt: null } : {}),
    });
    if (isEntityClosed(topic) || isUnannounced) {
      await this.notifyFollowers(topic, 'topic.opened', actor);
    }
    return this.afterChange(id, actor);
  }

  async archive(id: string, actor: Actor): Promise<TopicDto> {
    const topic = await this.requireVisible(id, actor);
    const now = new Date();
    await this.repo.updateTopic(id, {
      archivedAt: topic.archivedAt ?? now,
      willOpenAt: null,
      closedAt: topic.closedAt ?? now,
    });
    return this.afterChange(id, actor);
  }

  async unarchive(id: string, actor: Actor): Promise<TopicDto> {
    await this.requireVisible(id, actor);
    await this.repo.updateTopic(id, { archivedAt: null });
    return this.afterChange(id, actor);
  }

  async delete(id: string, actor: Actor): Promise<void> {
    const { eventId } = await this.requireVisible(id, actor);
    await this.repo.deleteTopic(id);
    await this.deps.notifier.forget({ type: 'topic', id });
    this.publish(id, 'topic.deleted');
    this.tellAgenda(eventId);
  }

  /** Copies the setup to a new draft, without what people wrote and without dates. */
  async duplicate(id: string, actor: Actor): Promise<TopicDto> {
    const source = await this.get(id, actor);
    const base = `${source.name} (copy)`;
    return this.create(
      {
        type: source.type,
        name: base.slice(0, 200),
        content: source.content,
        categoryId: source.categoryId,
        eventId: source.eventId,
        publishedSince: null,
        willOpenAt: null,
        opensByHand: source.isClosed,
        willCloseAt: null,
        acceptAnswersUntil: null,
        shouldBeLiveAt: null,
        mustBeSigned: source.mustBeSigned,
        appreciations: source.appreciations,
        subjects: source.subjects.map(({ type, userId, name, email }) => ({
          type,
          userId,
          // The account of a person has the name, maybe a newer one than this topic.
          name: userId ? '' : name,
          email,
        })),
        attachments: source.attachments.map(({ mediaFileId, label }) => ({ mediaFileId, label })),
      },
      actor,
    );
  }

  // --- Related topics --------------------------------------------------------------------------

  async listRelated(id: string, actor: Actor): Promise<TopicSummaryDto[]> {
    await this.requireVisible(id, actor);
    const now = new Date();
    const rows = await this.repo.listRelated(id, this.visibleTo(actor));
    return rows.map((row) => toSummaryDto(row, actor, now));
  }

  async link(id: string, otherId: string, actor: Actor): Promise<void> {
    if (id === otherId) {
      throw badRequest('INVALID_RELATED_TOPIC', 'A topic cannot be related to itself');
    }
    await Promise.all([this.requireVisible(id, actor), this.requireVisible(otherId, actor)]);
    await this.repo.linkTopics(id, otherId);
  }

  async unlink(id: string, otherId: string, actor: Actor): Promise<void> {
    await this.requireVisible(id, actor);
    await this.repo.unlinkTopics(id, otherId);
  }

  // --- Helpers ---------------------------------------------------------------------------------

  publish(topicId: string, event: string, payload: Record<string, unknown> = {}): void {
    this.deps.realtime.publish(realtimeChannels.topic(topicId), event, { topicId, ...payload });
  }

  /** The agenda lists the procedural questions of every topic of the event. */
  tellAgenda(eventId: string): void {
    this.deps.realtime.publish(realtimeChannels.agenda(eventId), 'questions.updated', { eventId });
  }

  /** Without an actor when the app did it by itself. */
  async notifyFollowers(topic: Topic, event: NotificationEvent, actor?: Actor): Promise<void> {
    // A topic can become a draft again after people started to follow it.
    if (isEntityDraft(topic)) return;
    await this.deps.notifier.notifyFollowers({
      event,
      target: { type: 'topic', id: topic.id },
      title: topic.name,
      path: `/topics/${topic.id}`,
      ...(actor ? { actorId: actor.id } : {}),
    });
  }

  /** What followers read. A change to dates or people alone is not news. */
  private async readable({ id, name, content }: Topic): Promise<string> {
    const attachments = await this.repo.listAttachments(id);
    return JSON.stringify([name, content, attachments.map((entry) => entry.mediaFileId)]);
  }

  private async afterChange(id: string, actor: Actor): Promise<TopicDto> {
    const topic = await this.get(id, actor);
    this.publish(id, 'topic.updated');
    this.tellAgenda(topic.eventId);
    if (!topic.isDraft) {
      for (const { userId } of topic.subjects) {
        if (userId) await this.deps.badges.awardIfEligible(userId, 'RISING_STAR');
      }
    }
    return topic;
  }

  private async assertCategoryAndEvent(categoryId?: string, eventId?: string): Promise<void> {
    if (!(await this.repo.categoryAndEventExist(categoryId, eventId))) {
      throw badRequest('CATEGORY_OR_EVENT_NOT_FOUND', 'The category or event does not exist');
    }
  }

  private async buildSubjects(
    subjects: readonly TopicSubjectInput[],
  ): Promise<Prisma.TopicSubjectCreateWithoutTopicInput[]> {
    const userIds = subjects.flatMap((s) => (s.type === 'USER' && s.userId ? [s.userId] : []));
    await ensureUserStubs(this.deps.prisma, userIds);
    await nameUserStubs(
      this.deps.prisma,
      new Map(subjects.flatMap(({ userId, name }) => (userId && name ? [[userId, name]] : []))),
    );
    const users = new Map((await this.repo.findUsers(userIds)).map((user) => [user.id, user]));
    return subjects.map((subject, sortOrder) => {
      const user = subject.type === 'USER' ? users.get(subject.userId ?? '') : undefined;
      if (!user) {
        return {
          type: subject.type,
          externalId: subject.name,
          name: subject.name,
          email: subject.email,
          sortOrder,
        };
      }
      return {
        type: subject.type,
        externalId: user.id,
        user: { connect: { id: user.id } },
        name: fullName(user) || user.id,
        avatarUrl: user.avatarUrl,
        section: user.section,
        country: user.country,
        email: user.email || subject.email,
        sortOrder,
      };
    });
  }
}

function assertHasSubjects(subjects: readonly unknown[]): void {
  if (subjects.length === 0) {
    throw badRequest('SUBJECT_REQUIRED', 'Add at least one person, section or country');
  }
}

function assertDates(willCloseAt: string | null, acceptAnswersUntil: string | null): void {
  if (willCloseAt && acceptAnswersUntil && new Date(acceptAnswersUntil) < new Date(willCloseAt)) {
    throw badRequest(
      'INVALID_DATES',
      'Answers must be accepted at least until the topic closes for questions',
    );
  }
}

// --- Who can do what -----------------------------------------------------------------------------

export function canPost(topic: Topic, actor: Actor, now: Date): boolean {
  return canUserInteract(actor, topic, now);
}

/** Upvotes and claps stay possible after a topic closed, until it is archived. */
export function canReact(topic: Topic, actor: Actor, now: Date): boolean {
  return canPost({ ...topic, willOpenAt: null, closedAt: null, willCloseAt: null }, actor, now);
}

export function canAnswer(topic: TopicRow, actor: Actor, now: Date): boolean {
  const subjectIds = topic.subjects.flatMap((subject) => subject.userId ?? []);
  const user = { id: actor.id, mayActForAll: actor.permissions.has('topics.manage') };
  return !actor.isBanned && canAnswerQuestion(topic, subjectIds, user, now);
}
