import {
  formatUserOrigin,
  isEntityArchived,
  isEntityClosed,
  type PaginationQuery,
  type QuestionDto,
  type QuestionInput,
  type QuestionSort,
  type QuestionsListDto,
  type UserSummaryDto,
} from '@ga-app/shared';
import { fullName, toUserSummary, type UserSummaryRow } from '../../core/db/users.js';
import { conflict, forbidden, notFound, tooManyRequests } from '../../core/errors.js';
import { queueEmails, webUrl } from '../../core/mail/notifications.js';
import { paginationMeta } from '../../core/pagination.js';
import { FixedWindowLimiter } from '../../core/rate-limit.js';
import type { SheetSpec } from '../../core/spreadsheet.js';
import type { AppDeps } from '../../types.js';
import { type Actor, toQuestionDto } from './mappers.js';
import type { QuestionRow, TopicRow, TopicsRepository } from './repository.js';
import { canAnswer, canPost, canReact, type TopicsService } from './service.js';

/** Every question and answer can send an e-mail, so one person cannot post them without limit. */
const MAX_POSTS = 30;
const POST_WINDOW_MS = 60_000;

export function topicClosed() {
  return forbidden('TOPIC_CLOSED', 'This topic is closed, or not open to your role');
}

/** Written questions and answers on STANDARD topics. */
export class QuestionsService {
  private readonly posts = new FixedWindowLimiter(MAX_POSTS, POST_WINDOW_MS);

  constructor(
    private readonly repo: TopicsRepository,
    private readonly topics: TopicsService,
    private readonly deps: AppDeps,
  ) {}

  private async requireTopic(topicId: string, actor: Actor): Promise<TopicRow> {
    const topic = await this.topics.requireVisible(topicId, actor);
    if (topic.type !== 'STANDARD') {
      throw notFound('NOT_A_STANDARD_TOPIC', 'This topic does not have written questions');
    }
    return topic;
  }

  private async requireQuestion(
    topicId: string,
    id: string,
    actor: Actor,
  ): Promise<{ topic: TopicRow; question: QuestionRow }> {
    const topic = await this.requireTopic(topicId, actor);
    const question = await this.repo.findQuestion(topicId, id, actor.id);
    if (!question) throw notFound('QUESTION_NOT_FOUND', 'Question not found');
    return { topic, question };
  }

  // --- Questions -------------------------------------------------------------------------------

  async list(
    topicId: string,
    actor: Actor,
    options: { search?: string; sort: QuestionSort; page: PaginationQuery },
  ): Promise<QuestionsListDto> {
    const topic = await this.requireTopic(topicId, actor);
    const search = options.search?.trim();
    const { rows, total } = await this.repo.listQuestions(
      {
        topicId,
        ...(search ? { id: { in: await this.repo.searchQuestionIds(topicId, search) } } : {}),
      },
      options.sort,
      options.page,
      actor.id,
    );
    const now = new Date();
    return {
      questions: rows.map((row) => toQuestionDto(row, topic, actor, now)),
      ...paginationMeta(options.page, total),
    };
  }

  async get(topicId: string, id: string, actor: Actor): Promise<QuestionDto> {
    const { topic, question } = await this.requireQuestion(topicId, id, actor);
    return toQuestionDto(question, topic, actor, new Date());
  }

  async create(topicId: string, input: QuestionInput, actor: Actor): Promise<QuestionDto> {
    const topic = await this.requireTopic(topicId, actor);
    if (!canPost(topic, actor, await this.topics.getRoleMap(), new Date())) throw topicClosed();
    this.assertNotTooFast(topicId, actor);

    const id = await this.repo.createQuestion({ topicId, authorUserId: actor.id, ...input });
    await this.notifySubjects(topic, { id, summary: input.summary }, actor);
    await this.topics.notifyFollowers(topic, 'topic.question', actor);
    await this.deps.badges.awardIfEligible(
      actor.id,
      'FIRST_QUESTION',
      'QUESTIONS_MASTER',
      'FIRST_DANCE',
    );
    return this.changed(topicId, id, actor);
  }

  async update(
    topicId: string,
    id: string,
    input: QuestionInput,
    actor: Actor,
  ): Promise<QuestionDto> {
    await this.assertCanEdit(topicId, id, actor);
    if (!(await this.repo.updateUnanswered(id, input))) throw questionAnswered();
    return this.changed(topicId, id, actor);
  }

  async delete(topicId: string, id: string, actor: Actor): Promise<void> {
    await this.assertCanEdit(topicId, id, actor);
    if (!(await this.repo.deleteUnanswered(id))) throw questionAnswered();
    this.topics.publish(topicId, 'question.updated', { questionId: id });
  }

  private async assertCanEdit(topicId: string, id: string, actor: Actor): Promise<void> {
    const { topic, question } = await this.requireQuestion(topicId, id, actor);
    if (question.authorUserId !== actor.id && !actor.permissions.has('topics.moderate')) {
      throw forbidden('FORBIDDEN', 'You can only change your own questions');
    }
    if (question.answers.length > 0) throw questionAnswered();
    if (isEntityClosed(topic)) throw topicClosed();
  }

  async setUpvote(topicId: string, id: string, upvoted: boolean, actor: Actor): Promise<void> {
    const { topic, question } = await this.requireQuestion(topicId, id, actor);
    await this.assertCanReact(topic, actor);
    await this.repo.setQuestionUpvote(id, actor.id, upvoted);
    if (upvoted) {
      await this.deps.badges.awardIfEligible(actor.id, 'NEWCOMER', 'LOVE_GIVER');
      await this.deps.badges.awardIfEligible(question.authorUserId, 'CROWD_FAVOURITE');
    }
    this.topics.publish(topicId, 'question.updated', { questionId: id });
  }

  async upvoters(topicId: string, id: string, actor: Actor): Promise<UserSummaryDto[]> {
    await this.requireQuestion(topicId, id, actor);
    return (await this.repo.listQuestionUpvoters(id)).map(toUserSummary);
  }

  // --- Answers ---------------------------------------------------------------------------------

  async createAnswer(
    topicId: string,
    questionId: string,
    text: string,
    actor: Actor,
  ): Promise<QuestionDto['answers'][number]> {
    const { topic, question } = await this.requireQuestion(topicId, questionId, actor);
    this.assertCanAnswer(topic, actor);
    this.assertNotTooFast(topicId, actor);
    const answerId = await this.repo.createAnswer(questionId, actor.id, text);
    await this.notifyAuthor(topic, question, answerId, actor);
    await this.deps.badges.awardIfEligible(actor.id, 'KNOW_IT_ALL');
    await this.topics.notifyFollowers(topic, 'topic.answer', actor);
    return this.answerOf(await this.changed(topicId, questionId, actor), answerId);
  }

  async updateAnswer(
    topicId: string,
    questionId: string,
    answerId: string,
    text: string,
    actor: Actor,
  ): Promise<QuestionDto['answers'][number]> {
    await this.assertCanEditAnswer(topicId, questionId, answerId, actor);
    await this.repo.updateAnswer(answerId, text);
    return this.answerOf(await this.changed(topicId, questionId, actor), answerId);
  }

  async deleteAnswer(
    topicId: string,
    questionId: string,
    answerId: string,
    actor: Actor,
  ): Promise<void> {
    await this.assertCanEditAnswer(topicId, questionId, answerId, actor);
    await this.repo.deleteAnswer(answerId);
    this.topics.publish(topicId, 'question.updated', { questionId });
  }

  async setClap(
    topicId: string,
    questionId: string,
    answerId: string,
    clapped: boolean,
    actor: Actor,
  ): Promise<void> {
    const { topic } = await this.requireQuestion(topicId, questionId, actor);
    const answer = await this.requireAnswer(questionId, answerId);
    await this.assertCanReact(topic, actor);
    await this.repo.setAnswerClap(answerId, actor.id, clapped);
    if (clapped) {
      await this.deps.badges.awardIfEligible(actor.id, 'CHEERGIVER');
      await this.deps.badges.awardIfEligible(answer.authorUserId, 'STANDING_OVATION');
    }
    this.topics.publish(topicId, 'question.updated', { questionId });
  }

  async clappers(
    topicId: string,
    questionId: string,
    answerId: string,
    actor: Actor,
  ): Promise<UserSummaryDto[]> {
    await this.requireQuestion(topicId, questionId, actor);
    await this.requireAnswer(questionId, answerId);
    return (await this.repo.listAnswerClappers(answerId)).map(toUserSummary);
  }

  // --- Export ----------------------------------------------------------------------------------

  async exportSheets(topicId: string, actor: Actor): Promise<SheetSpec[]> {
    const { rows } = await this.repo.listQuestions({ topicId }, 'oldest', null, actor.id);
    const person = (user: UserSummaryRow) =>
      [fullName(user), formatUserOrigin(user, 'both')].filter(Boolean).join(', ');
    return [
      {
        name: 'Questions',
        header: ['Asked at', 'Author', 'Summary', 'Question', 'Upvotes', 'Answers'],
        rows: rows.map((row) => [
          row.createdAt,
          person(row.author),
          row.summary,
          row.text,
          row._count.upvotes,
          row.answers.length,
        ]),
      },
      {
        name: 'Answers',
        header: ['Answered at', 'Question', 'Author', 'Answer', 'Claps'],
        rows: rows.flatMap((row) =>
          row.answers.map((answer) => [
            answer.createdAt,
            row.summary,
            person(answer.author),
            answer.text,
            answer._count.claps,
          ]),
        ),
      },
    ];
  }

  // --- Helpers ---------------------------------------------------------------------------------

  private async changed(topicId: string, id: string, actor: Actor): Promise<QuestionDto> {
    this.topics.publish(topicId, 'question.updated', { questionId: id });
    return this.get(topicId, id, actor);
  }

  private answerOf(question: QuestionDto, answerId: string): QuestionDto['answers'][number] {
    const answer = question.answers.find((entry) => entry.id === answerId);
    if (!answer) throw notFound('ANSWER_NOT_FOUND', 'Answer not found');
    return answer;
  }

  private async requireAnswer(questionId: string, answerId: string) {
    const answer = await this.repo.findAnswer(questionId, answerId);
    if (!answer) throw notFound('ANSWER_NOT_FOUND', 'Answer not found');
    return answer;
  }

  private assertNotTooFast(topicId: string, actor: Actor): void {
    if (!this.posts.hit(`${topicId}|${actor.id}`)) {
      throw tooManyRequests('TOO_MANY_MESSAGES', 'You are posting too fast. Wait a minute.');
    }
  }

  private assertCanAnswer(topic: TopicRow, actor: Actor): void {
    if (!canAnswer(topic, actor, new Date())) {
      throw forbidden(
        'CANNOT_ANSWER',
        'Only the people this topic is about can answer, until answers close',
      );
    }
  }

  private async assertCanEditAnswer(
    topicId: string,
    questionId: string,
    answerId: string,
    actor: Actor,
  ): Promise<void> {
    const { topic } = await this.requireQuestion(topicId, questionId, actor);
    const answer = await this.requireAnswer(questionId, answerId);
    // Moderating goes on after the last day for answers, until the topic is archived.
    const isModerator = actor.permissions.has('topics.moderate') && !isEntityArchived(topic);
    if (isModerator) return;
    this.assertCanAnswer(topic, actor);
    if (answer.authorUserId !== actor.id) {
      throw forbidden('FORBIDDEN', 'You can only change your own answers');
    }
  }

  private async assertCanReact(topic: TopicRow, actor: Actor): Promise<void> {
    if (!canReact(topic, actor, await this.topics.getRoleMap(), new Date())) throw topicClosed();
  }

  /** Goes to the people the topic is about, never to the author of the question. */
  private async notifySubjects(
    topic: TopicRow,
    question: { id: string; summary: string },
    author: Actor,
  ): Promise<void> {
    const recipients = new Map<string, string>();
    for (const { user, userId, email, name } of topic.subjects) {
      if (userId === author.id || user?.emailNotificationsEnabled === false) continue;
      const address = (user?.email || email || '').toLowerCase();
      if (address) recipients.set(address, user?.firstName || name);
    }
    await this.queue(
      topic,
      question.summary,
      `question=${question.id}`,
      'notify-new-question',
      [...recipients].map(([to, user]) => ({ to, user })),
    );
  }

  private async notifyAuthor(
    topic: TopicRow,
    question: QuestionRow,
    answerId: string,
    actor: Actor,
  ): Promise<void> {
    if (question.authorUserId === actor.id) return;
    const author = await this.deps.prisma.user.findUnique({
      where: { id: question.authorUserId },
      select: { email: true, firstName: true, emailNotificationsEnabled: true },
    });
    if (!author?.email || !author.emailNotificationsEnabled) return;
    const link = `question=${question.id}&answer=${answerId}`;
    await this.queue(topic, question.summary, link, 'notify-new-answer', [
      { to: author.email, user: author.firstName },
    ]);
  }

  private async queue(
    topic: TopicRow,
    summary: string,
    link: string,
    templateKey: 'notify-new-question' | 'notify-new-answer',
    recipients: Array<{ to: string; user: string }>,
  ): Promise<void> {
    if (recipients.length === 0) return;
    const locale = (await this.repo.getDefaults())?.defaultLanguage ?? 'en';
    await queueEmails(
      this.deps,
      recipients.map(({ to, user }) => ({
        to,
        templateKey,
        locale,
        variables: {
          user,
          title: topic.name,
          detail: summary,
          url: webUrl(this.deps, `/topics/${topic.id}/standard?${link}`),
        },
      })),
    );
  }
}

function questionAnswered() {
  return conflict('QUESTION_ANSWERED', 'A question can no longer change once it is answered');
}
