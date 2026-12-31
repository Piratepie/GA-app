import {
  canEditQuestion,
  type EditPostInput,
  formatUserOrigin,
  isEntityArchived,
  type PostDto,
  type PostInput,
  type UserSummaryDto,
} from '@ga-app/shared';
import {
  FORMER_MEMBER_ID,
  fullName,
  toUserSummary,
  type UserSummaryRow,
} from '../../core/db/users.js';
import { badRequest, conflict, forbidden, notFound, tooManyRequests } from '../../core/errors.js';
import { queueEmails, webUrl } from '../../core/mail/notifications.js';
import { findPeopleWith } from '../../core/permissions/index.js';
import { FixedWindowLimiter } from '../../core/rate-limit.js';
import { realtimeChannels } from '../../core/realtime/hub.js';
import type { SheetSpec } from '../../core/spreadsheet.js';
import type { AppDeps } from '../../types.js';
import { type Actor, authorOf, toPostDto, toPostEvent } from './mappers.js';
import type { PostRow, TopicRow, TopicsRepository } from './repository.js';
import { canAnswer, canPost, canReact, type TopicsService } from './service.js';

/** Questions and answers can send an e-mail, so one person cannot post them without limit. */
const MAX_POSTS = 15;
const POST_WINDOW_MS = 60_000;

/** What people write in a topic: questions, answers and appreciations. The same for every topic. */
export class PostsService {
  private readonly posts = new FixedWindowLimiter(MAX_POSTS, POST_WINDOW_MS);

  constructor(
    private readonly repo: TopicsRepository,
    private readonly topics: TopicsService,
    private readonly deps: AppDeps,
  ) {}

  private async requirePost(
    topicId: string,
    id: string,
    actor: Actor,
  ): Promise<{ topic: TopicRow; post: PostRow }> {
    const topic = await this.topics.requireVisible(topicId, actor);
    const post = await this.repo.findPost(topicId, id, actor.id);
    if (!post) throw notFound('POST_NOT_FOUND', 'This was deleted, or belongs to another topic');
    return { topic, post };
  }

  private async requireQuestion(topicId: string, id: string, actor: Actor) {
    const found = await this.requirePost(topicId, id, actor);
    if (found.post.kind !== 'QUESTION') throw badRequest('NOT_A_QUESTION', 'This is no question');
    return found;
  }

  // --- Reading and writing ---------------------------------------------------------------------

  /** Questions with their answers, and appreciations. Newest first. */
  async list(topicId: string, actor: Actor, search = ''): Promise<PostDto[]> {
    await this.topics.requireVisible(topicId, actor);
    const words = search.trim();
    const ids = words ? await this.repo.searchQuestionIds(topicId, words) : undefined;
    const now = new Date();
    return (await this.repo.listPosts(topicId, actor.id, ids)).map((row) =>
      toPostDto(row, actor, now),
    );
  }

  async create(topicId: string, input: PostInput, actor: Actor): Promise<PostDto> {
    const topic = await this.topics.requireVisible(topicId, actor);
    const question =
      input.kind === 'ANSWER'
        ? (await this.requireQuestion(topicId, input.parentId, actor)).post
        : null;
    const isProcedural = input.kind === 'QUESTION' && input.isProcedural;
    if (question) assertCanAnswer(topic, actor);
    else if (!(isProcedural ? canReact : canPost)(topic, actor, new Date())) throw topicClosed();
    if (input.kind === 'APPRECIATION' && !topic.appreciations) {
      throw badRequest('APPRECIATIONS_DISABLED', 'This topic does not accept appreciations');
    }
    if (isProcedural && !(await this.topics.canAskProcedural(topic, actor, new Date()))) {
      throw forbidden('NO_RIGHT_TO_PROPOSE', 'You cannot ask procedural questions at this event');
    }
    const isAnonymous = input.kind !== 'ANSWER' && input.anonymous;
    if (isAnonymous && (input.kind === 'QUESTION' || topic.mustBeSigned)) {
      throw badRequest('MUST_BE_SIGNED', 'This needs the name of its author');
    }
    if (!this.posts.hit(`${topicId}|${actor.id}`)) {
      throw tooManyRequests('TOO_MANY_MESSAGES', 'You are posting too fast. Wait a minute.');
    }

    const id = await this.repo.createPost({
      topicId,
      kind: input.kind,
      parentId: question?.id ?? null,
      summary: input.kind === 'QUESTION' ? input.summary : null,
      text: input.text,
      isAnonymous,
      isProcedural,
      authorUserId: actor.id,
    });
    const post = await this.changed(topicId, id, actor);
    if (question?.isProcedural) this.topics.tellAgenda(topic.eventId);
    if (question) await this.afterAnswer(topic, question, id, actor);
    else if (input.kind === 'QUESTION') await this.afterQuestion(topic, post, actor);
    return post;
  }

  private async afterQuestion(topic: TopicRow, question: PostDto, actor: Actor): Promise<void> {
    await this.emailAnswerers(topic, question, actor);
    await this.topics.notifyFollowers(topic, 'topic.question', actor);
    if (question.isProcedural) await this.notifyTeam(topic, question, actor);
    await this.deps.badges.awardIfEligible(
      actor.id,
      'FIRST_QUESTION',
      'QUESTIONS_MASTER',
      'FIRST_DANCE',
    );
  }

  /** The same as for one on the agenda, because the team has to deal with it wherever it is. */
  private async notifyTeam(topic: TopicRow, question: PostDto, actor: Actor): Promise<void> {
    await this.deps.notifier.notify(
      {
        event: 'agenda.amended',
        target: { type: 'agenda', id: topic.eventId },
        title: topic.name,
        path: `/topics/${topic.id}?post=${question.id}`,
        actorId: actor.id,
      },
      await findPeopleWith(this.deps.prisma, ['agenda.manage']),
    );
  }

  private async afterAnswer(
    topic: TopicRow,
    question: PostRow,
    answerId: string,
    actor: Actor,
  ): Promise<void> {
    await this.emailAuthor(topic, question, answerId, actor);
    await this.topics.notifyFollowers(topic, 'topic.answer', actor);
    await this.deps.badges.awardIfEligible(actor.id, 'KNOW_IT_ALL');
  }

  async update(topicId: string, id: string, input: EditPostInput, actor: Actor): Promise<PostDto> {
    const { topic, post } = await this.requirePost(topicId, id, actor);
    if (post.kind === 'APPRECIATION') {
      throw badRequest('NOT_A_QUESTION', 'An appreciation cannot change');
    }
    if (post.kind === 'ANSWER') {
      assertCanChangeAnswer(topic, post, actor);
      if (!input.text) throw badRequest('VALIDATION_ERROR', 'An answer is required');
      await this.repo.updatePost(id, { text: input.text });
      return this.changed(topicId, id, actor);
    }
    const mayActForAll = actor.permissions.has('topics.manage');
    if (post.authorUserId !== actor.id && !mayActForAll) throw notYours();
    if (!input.summary) throw badRequest('VALIDATION_ERROR', 'A summary is required');
    if (post.completedAt) throw completed();
    const question = { authorUserId: post.authorUserId, answerCount: post.answers.length };
    if (!canEditQuestion(question, topic, { id: actor.id, mayActForAll })) {
      throw question.answerCount > 0 ? questionAnswered() : topicClosed();
    }
    const { summary, text } = input;
    if (!(await this.repo.updateUnanswered(id, { summary, text }))) throw questionAnswered();
    return this.changed(topicId, id, actor);
  }

  /** The chair can delete everything. Others only what they wrote, until somebody answered it. */
  async delete(topicId: string, id: string, actor: Actor): Promise<void> {
    const { topic, post } = await this.requirePost(topicId, id, actor);
    if (post.kind === 'ANSWER') assertCanChangeAnswer(topic, post, actor);
    else if (!actor.permissions.has('topics.manage')) {
      if (post.authorUserId !== actor.id) throw notYours();
      if (topic.archivedAt) throw archived();
      if (!(await this.repo.deleteUnanswered(id))) throw questionAnswered();
    }
    await this.repo.deletePost(id);
    this.topics.publish(topicId, 'post.deleted', { postId: id });
    if (post.isProcedural || post.kind === 'ANSWER') this.topics.tellAgenda(topic.eventId);
  }

  /** Works for anonymous appreciations too, without revealing to the moderator who wrote it. */
  async deleteAndBan(topicId: string, id: string, actor: Actor): Promise<void> {
    const { topic, post } = await this.requirePost(topicId, id, actor);
    if (post.authorUserId === FORMER_MEMBER_ID) {
      throw conflict('AUTHOR_UNKNOWN', 'The app no longer knows who wrote this');
    }
    if (await this.repo.isAdmin(post.authorUserId)) {
      throw conflict('CANNOT_BAN_ADMIN', 'Administrators cannot be banned');
    }
    await this.repo.deletePostAndBan(id, post.authorUserId, new Date());
    this.topics.publish(topicId, 'post.deleted', { postId: id });
    if (post.isProcedural || post.kind === 'ANSWER') this.topics.tellAgenda(topic.eventId);
    this.deps.realtime.publish(realtimeChannels.user(post.authorUserId), 'user.updated', {});
    this.deps.realtime.evictUser(post.authorUserId);
  }

  // --- Reactions -------------------------------------------------------------------------------

  /** An upvote on a question, claps for an answer or a heart: the kind of the post says which. */
  async setReaction(topicId: string, id: string, isOn: boolean, actor: Actor): Promise<PostDto> {
    const { topic, post } = await this.requirePost(topicId, id, actor);
    if (!canReact(topic, actor, new Date())) throw topicClosed();
    await this.repo.setReaction(id, actor.id, isOn);
    const isAnswer = post.kind === 'ANSWER';
    if (isOn) {
      const { badges } = this.deps;
      if (isAnswer) await badges.awardIfEligible(actor.id, 'CHEERGIVER');
      else await badges.awardIfEligible(actor.id, 'NEWCOMER', 'LOVE_GIVER');
      // Not for an anonymous post: a new badge could give away who wrote it.
      if (!post.isAnonymous) {
        const badge = isAnswer ? 'STANDING_OVATION' : 'CROWD_FAVOURITE';
        await badges.awardIfEligible(post.authorUserId, badge);
      }
    }
    return this.changed(topicId, id, actor, { isReaction: true });
  }

  async reactors(topicId: string, id: string, actor: Actor): Promise<UserSummaryDto[]> {
    await this.requirePost(topicId, id, actor);
    return (await this.repo.listReactors(id)).map(toUserSummary);
  }

  // --- Dealing with questions ------------------------------------------------------------------

  async setCompleted(
    topicId: string,
    id: string,
    isCompleted: boolean,
    actor: Actor,
  ): Promise<PostDto> {
    const { topic, post } = await this.requirePost(topicId, id, actor);
    if (topic.archivedAt) throw archived();
    if (post.kind === 'ANSWER') throw badRequest('NOT_A_QUESTION', 'This is no question');
    if (
      !actor.permissions.has('topics.manage') &&
      (post.authorUserId !== actor.id || !isCompleted)
    ) {
      throw notYours();
    }
    await this.repo.setCompleted(id, isCompleted ? new Date() : null);
    return this.changed(topicId, id, actor);
  }

  /** Puts one question in front of the room, instead of the one before it. */
  async setDiscussed(
    topicId: string,
    id: string,
    isDiscussed: boolean,
    actor: Actor,
  ): Promise<PostDto> {
    const { topic, post } = await this.requireQuestion(topicId, id, actor);
    if (topic.archivedAt) throw archived();
    if (isDiscussed && post.completedAt) throw completed();
    const previousId = await this.repo.setDiscussed(topicId, id, isDiscussed ? new Date() : null);
    if (previousId) await this.changed(topicId, previousId, actor);
    return this.changed(topicId, id, actor);
  }

  /** Completes the question, and shows everybody which other question asks the same. */
  async markDuplicate(
    topicId: string,
    id: string,
    originalId: string,
    actor: Actor,
  ): Promise<PostDto> {
    const { topic, post } = await this.requireQuestion(topicId, id, actor);
    if (topic.archivedAt) throw archived();
    if (post.completedAt) throw completed();
    const now = new Date();
    const original = await this.repo.findVisibleQuestion(originalId, now);
    if (!original) throw notFound('QUESTION_NOT_FOUND', 'Question not found');
    if (original.id === id || original.sameAsId) {
      throw conflict('NOT_THE_ORIGINAL', 'Choose the question that was asked first');
    }
    await this.repo.setDuplicate(id, original.id, now);
    return this.changed(topicId, id, actor);
  }

  /** Only opens what was marked as double. Reopening an answered question is for who manages topics. */
  async unmarkDuplicate(topicId: string, id: string, actor: Actor): Promise<PostDto> {
    const { topic, post } = await this.requirePost(topicId, id, actor);
    if (topic.archivedAt) throw archived();
    if (!post.sameAs) throw conflict('NOT_A_DUPLICATE', 'This question is not marked as double');
    await this.repo.setCompleted(id, null);
    return this.changed(topicId, id, actor);
  }

  // --- Export ----------------------------------------------------------------------------------

  async exportSheets(topicId: string, actor: Actor): Promise<SheetSpec[]> {
    const rows = (await this.repo.listPosts(topicId, actor.id)).reverse();
    const questions = rows.filter(({ kind }) => kind === 'QUESTION');
    const writer = (post: { isAnonymous: boolean; author: UserSummaryRow }) => {
      const author = authorOf(post);
      if (!author) return 'Anonymous';
      return [fullName(author), formatUserOrigin(author, 'both')].filter(Boolean).join(', ');
    };
    return [
      {
        name: 'Questions',
        header: [
          'Asked at',
          'Author',
          'Procedural',
          'Summary',
          'Question',
          'Upvotes',
          'Answers',
          'Completed at',
        ],
        rows: questions.map((row) => [
          row.createdAt,
          writer(row),
          row.isProcedural ? 'Yes' : '',
          row.summary,
          row.text,
          row._count.reactions,
          row.answers.length,
          row.completedAt,
        ]),
      },
      {
        name: 'Answers',
        header: ['Answered at', 'Question', 'Author', 'Answer', 'Claps'],
        rows: questions.flatMap((row) =>
          row.answers.map((answer) => [
            answer.createdAt,
            row.summary,
            writer(answer),
            answer.text,
            answer._count.reactions,
          ]),
        ),
      },
      {
        name: 'Appreciations',
        header: ['Posted at', 'Author', 'Text', 'Upvotes'],
        rows: rows
          .filter(({ kind }) => kind === 'APPRECIATION')
          .map((row) => [row.createdAt, writer(row), row.text, row._count.reactions]),
      },
    ];
  }

  // --- Telling others --------------------------------------------------------------------------

  /** Sends the post as it is now to every open screen, and returns it as the actor sees it. */
  private async changed(
    topicId: string,
    id: string,
    actor: Actor,
    { isReaction = false } = {},
  ): Promise<PostDto> {
    const { topic, post } = await this.requirePost(topicId, id, actor);
    const now = new Date();
    this.topics.publish(topicId, 'post.saved', { post: toPostEvent(post, now) });
    // The whole room votes, and the agenda does not show how many did.
    if (post.isProcedural && !isReaction) this.topics.tellAgenda(topic.eventId);
    return toPostDto(post, actor, now);
  }

  /** Goes to the people who answer in this topic, never to the author of the question. */
  private async emailAnswerers(topic: TopicRow, question: PostDto, author: Actor): Promise<void> {
    const recipients = new Map<string, string>();
    for (const { user, userId, email, name } of topic.subjects) {
      if (userId === author.id || user?.emailNotificationsEnabled === false) continue;
      const address = (user?.email || email || '').toLowerCase();
      if (address) recipients.set(address, user?.firstName || name);
    }
    await this.email(
      topic,
      { templateKey: 'notify-new-question', detail: question.summary, postId: question.id },
      [...recipients].map(([to, user]) => ({ to, user })),
    );
  }

  private async emailAuthor(
    topic: TopicRow,
    question: PostRow,
    answerId: string,
    actor: Actor,
  ): Promise<void> {
    if (question.authorUserId === actor.id) return;
    const author = await this.deps.prisma.user.findUnique({
      where: { id: question.authorUserId },
      select: { email: true, firstName: true, emailNotificationsEnabled: true },
    });
    if (!author?.email || !author.emailNotificationsEnabled) return;
    await this.email(
      topic,
      { templateKey: 'notify-new-answer', detail: question.summary, postId: answerId },
      [{ to: author.email, user: author.firstName }],
    );
  }

  private async email(
    topic: TopicRow,
    about: {
      templateKey: 'notify-new-question' | 'notify-new-answer';
      detail: string | null;
      postId: string;
    },
    recipients: Array<{ to: string; user: string }>,
  ): Promise<void> {
    if (recipients.length === 0) return;
    const locale = (await this.repo.getDefaults())?.defaultLanguage ?? 'en';
    await queueEmails(
      this.deps,
      recipients.map(({ to, user }) => ({
        to,
        templateKey: about.templateKey,
        locale,
        variables: {
          user,
          title: topic.name,
          detail: about.detail ?? '',
          url: webUrl(this.deps, `/topics/${topic.id}?post=${about.postId}`),
        },
      })),
    );
  }
}

function assertCanAnswer(topic: TopicRow, actor: Actor): void {
  if (!canAnswer(topic, actor, new Date())) {
    throw forbidden(
      'CANNOT_ANSWER',
      'Only the people named in this topic can answer, until answers close',
    );
  }
}

function assertCanChangeAnswer(topic: TopicRow, answer: PostRow, actor: Actor): void {
  // Moderating goes on after the last day for answers, until the topic is archived.
  if (actor.permissions.has('topics.manage') && !isEntityArchived(topic)) return;
  assertCanAnswer(topic, actor);
  if (answer.authorUserId !== actor.id) throw notYours();
}

const topicClosed = () =>
  forbidden('TOPIC_CLOSED', 'This topic is closed, or you cannot take part in it');
const archived = () => forbidden('TOPIC_ARCHIVED', 'This topic is archived');
const notYours = () => forbidden('FORBIDDEN', 'You can only change what you wrote yourself');
const completed = () => conflict('MESSAGE_COMPLETED', 'This question was already completed');
const questionAnswered = () =>
  conflict('QUESTION_ANSWERED', 'A question can no longer change once it is answered');
