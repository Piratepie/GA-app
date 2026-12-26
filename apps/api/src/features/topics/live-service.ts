import {
  type CreateLiveMessageInput,
  formatUserOrigin,
  type LiveMessageDto,
  type LiveMessageReportDto,
  type ReportAnsweredInput,
  type UserSummaryDto,
} from '@ga-app/shared';
import { FORMER_MEMBER_ID, fullName, toUserSummary } from '../../core/db/users.js';
import { badRequest, conflict, forbidden, notFound, tooManyRequests } from '../../core/errors.js';
import { FixedWindowLimiter } from '../../core/rate-limit.js';
import { realtimeChannels } from '../../core/realtime/hub.js';
import type { SheetSpec } from '../../core/spreadsheet.js';
import type { AppDeps } from '../../types.js';
import { type Actor, toMessageDto, toMessageEvent, toReportDto } from './mappers.js';
import type { MessageRow, TopicRow, TopicsRepository } from './repository.js';
import { canPost, canReact, type TopicsService } from './service.js';

const MAX_POSTS = 15;
const POST_WINDOW_MS = 60_000;

/** The live wall of a LIVE topic: short questions and appreciations during a plenary. */
export class LiveMessagesService {
  private readonly posts = new FixedWindowLimiter(MAX_POSTS, POST_WINDOW_MS);
  private readonly reports = new FixedWindowLimiter(MAX_POSTS, POST_WINDOW_MS);

  constructor(
    private readonly repo: TopicsRepository,
    private readonly topics: TopicsService,
    private readonly deps: AppDeps,
  ) {}

  private async requireTopic(topicId: string, actor: Actor): Promise<TopicRow> {
    const topic = await this.topics.requireVisible(topicId, actor);
    if (topic.type !== 'LIVE') throw notFound('NOT_A_LIVE_TOPIC', 'This is not a live topic');
    return topic;
  }

  private async requireMessage(
    topicId: string,
    id: string,
    actor: Actor,
  ): Promise<{ topic: TopicRow; message: MessageRow }> {
    const topic = await this.requireTopic(topicId, actor);
    const message = await this.repo.findMessage(topicId, id, actor.id);
    if (!message) throw notFound('MESSAGE_NOT_FOUND', 'Message not found');
    return { topic, message };
  }

  async list(topicId: string, actor: Actor): Promise<LiveMessageDto[]> {
    await this.requireTopic(topicId, actor);
    const rows = await this.repo.listMessages(topicId, actor.id);
    return rows.map((row) => toMessageDto(row, actor));
  }

  async create(
    topicId: string,
    input: CreateLiveMessageInput,
    actor: Actor,
  ): Promise<LiveMessageDto> {
    const topic = await this.requireTopic(topicId, actor);
    if (!canPost(topic, actor, await this.topics.getRoleMap(), new Date())) {
      throw forbidden('TOPIC_CLOSED', 'This topic is closed, or not open to your role');
    }
    if (input.type === 'APPRECIATION' && !topic.appreciations) {
      throw badRequest('APPRECIATIONS_DISABLED', 'This topic does not accept appreciations');
    }
    if (input.type === 'QUESTION' && topic.mustBeSigned && input.anonymous) {
      throw badRequest('MUST_BE_SIGNED', 'Questions on this topic must be signed');
    }
    if (!this.posts.hit(`${topicId}|${actor.id}`)) {
      throw tooManyRequests('TOO_MANY_MESSAGES', 'You are posting too fast. Wait a minute.');
    }
    const message = await this.repo.createMessage({
      topicId,
      type: input.type,
      summary: input.type === 'QUESTION' ? input.summary : null,
      text: input.text,
      isAnonymous: input.anonymous,
      authorUserId: actor.id,
    });
    this.topics.publish(topicId, 'message.created', { message: toMessageEvent(message) });
    return toMessageDto(message, actor);
  }

  async setCompleted(
    topicId: string,
    id: string,
    completed: boolean,
    actor: Actor,
  ): Promise<LiveMessageDto> {
    const { message } = await this.requireMessage(topicId, id, actor);
    if (
      !actor.permissions.has('topics.moderate') &&
      (message.authorUserId !== actor.id || !completed)
    ) {
      throw forbidden('FORBIDDEN', 'You cannot change this message');
    }
    await this.repo.setMessageCompleted(id, completed ? new Date() : null);
    return this.changed(topicId, id, actor);
  }

  async delete(topicId: string, id: string, actor: Actor): Promise<void> {
    const { topic, message } = await this.requireMessage(topicId, id, actor);
    if (!actor.permissions.has('topics.moderate') && message.authorUserId !== actor.id) {
      throw forbidden('FORBIDDEN', 'You can only delete your own messages');
    }
    if (!actor.permissions.has('topics.moderate') && topic.archivedAt) {
      throw forbidden('TOPIC_ARCHIVED', 'This topic is archived');
    }
    await this.repo.deleteMessage(id);
    this.topics.publish(topicId, 'message.deleted', { messageId: id });
  }

  /** Works for anonymous messages too, without revealing to the moderator who wrote it. */
  async deleteAndBan(topicId: string, id: string, actor: Actor): Promise<void> {
    const { message } = await this.requireMessage(topicId, id, actor);
    if (message.authorUserId === FORMER_MEMBER_ID) {
      throw conflict('AUTHOR_UNKNOWN', 'The app no longer knows who wrote this message');
    }
    if (await this.repo.isAdmin(message.authorUserId)) {
      throw conflict('CANNOT_BAN_ADMIN', 'Administrators cannot be banned');
    }
    await this.repo.deleteMessageAndBan(id, message.authorUserId, new Date());
    this.topics.publish(topicId, 'message.deleted', { messageId: id });
    this.deps.realtime.publish(realtimeChannels.user(message.authorUserId), 'user.updated', {});
    this.deps.realtime.evictUser(message.authorUserId);
  }

  async setUpvote(
    topicId: string,
    id: string,
    upvoted: boolean,
    actor: Actor,
  ): Promise<LiveMessageDto> {
    const { topic, message } = await this.requireMessage(topicId, id, actor);
    if (!canReact(topic, actor, await this.topics.getRoleMap(), new Date())) {
      throw forbidden('TOPIC_CLOSED', 'This topic is archived, or not open to your role');
    }
    await this.repo.setMessageUpvote(id, actor.id, upvoted);
    if (upvoted) {
      await this.deps.badges.awardIfEligible(actor.id, 'NEWCOMER', 'LOVE_GIVER');
      // Not for an anonymous message: a new badge could give away who wrote it.
      if (!message.isAnonymous) {
        await this.deps.badges.awardIfEligible(message.authorUserId, 'CROWD_FAVOURITE');
      }
    }
    return this.changed(topicId, id, actor);
  }

  async upvoters(topicId: string, id: string, actor: Actor): Promise<UserSummaryDto[]> {
    await this.requireMessage(topicId, id, actor);
    return (await this.repo.listMessageUpvoters(id)).map(toUserSummary);
  }

  /** Only tells the moderators; the question stays open until they decide. */
  async report(
    topicId: string,
    id: string,
    { questionId, note = '' }: ReportAnsweredInput,
    actor: Actor,
  ): Promise<LiveMessageDto> {
    const { topic, message } = await this.requireMessage(topicId, id, actor);
    const now = new Date();
    if (!canReact(topic, actor, await this.topics.getRoleMap(), now)) {
      throw forbidden('TOPIC_CLOSED', 'This topic is archived, or not open to your role');
    }
    if (message.type !== 'QUESTION') throw badRequest('NOT_A_QUESTION', 'This is not a question');
    if (message.completedAt) {
      throw conflict('MESSAGE_COMPLETED', 'This question was already completed');
    }
    if (questionId && !(await this.repo.isPublishedQuestion(questionId, now))) {
      throw notFound('QUESTION_NOT_FOUND', 'Question not found');
    }
    if (!this.reports.hit(`${topicId}|${actor.id}`)) {
      throw tooManyRequests('TOO_MANY_MESSAGES', 'You are posting too fast. Wait a minute.');
    }
    const report = { messageId: id, reporterUserId: actor.id, questionId, note };
    if (!(await this.repo.createReport(report))) {
      throw conflict('ALREADY_REPORTED', 'You reported this question already');
    }
    return { ...toMessageDto(message, actor), hasReported: true };
  }

  async openReports(topicId: string, actor: Actor): Promise<LiveMessageReportDto[]> {
    await this.requireTopic(topicId, actor);
    const now = new Date();
    return (await this.repo.listOpenReports(topicId)).map((report) => toReportDto(report, now));
  }

  /** Completes the question, and shows everybody where the answer is. */
  async confirmReport(topicId: string, reportId: string, actor: Actor): Promise<LiveMessageDto> {
    await this.requireTopic(topicId, actor);
    const report = await this.repo.findReport(topicId, reportId);
    if (!report) throw notFound('REPORT_NOT_FOUND', 'Report not found');
    await this.repo.setAnsweredElsewhere(report.messageId, report.questionId, new Date());
    return this.changed(topicId, report.messageId, actor);
  }

  async dismissReports(topicId: string, ids: readonly string[], actor: Actor): Promise<void> {
    await this.requireTopic(topicId, actor);
    await this.repo.dismissReports(topicId, ids, new Date());
  }

  async exportSheets(topicId: string, actor: Actor): Promise<SheetSpec[]> {
    const rows = await this.repo.listMessages(topicId, actor.id);
    return [
      {
        name: 'Messages',
        header: ['Posted at', 'Type', 'Author', 'Summary', 'Text', 'Upvotes', 'Completed at'],
        rows: rows.map((row) => [
          row.createdAt,
          row.type === 'QUESTION' ? 'Question' : 'Appreciation',
          row.isAnonymous
            ? 'Anonymous'
            : [fullName(row.author), formatUserOrigin(row.author, 'both')]
                .filter(Boolean)
                .join(', '),
          row.summary,
          row.text,
          row._count.upvotes,
          row.completedAt,
        ]),
      },
    ];
  }

  private async changed(topicId: string, id: string, actor: Actor): Promise<LiveMessageDto> {
    const { message } = await this.requireMessage(topicId, id, actor);
    this.topics.publish(topicId, 'message.updated', { message: toMessageEvent(message) });
    return toMessageDto(message, actor);
  }
}
