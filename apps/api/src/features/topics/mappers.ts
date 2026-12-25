import {
  type AnswerDto,
  type CategoryColor,
  canEditQuestion,
  type DraftDto,
  isEntityClosed,
  isEntityDraft,
  type LiveMessageDto,
  type LiveMessageEventDto,
  type LiveMessageReportDto,
  type QuestionDto,
  type TopicSubjectDto,
  type TopicSummaryDto,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { fullName, toUserSummary } from '../../core/db/users.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import type { Topic, UserDraft } from '../../generated/prisma/client.js';
import type {
  LinkedQuestionRow,
  MessageRow,
  QuestionRow,
  ReportRow,
  SubjectRow,
  TopicRow,
} from './repository.js';

export type Actor = Pick<
  CurrentUser,
  'id' | 'permissions' | 'isBanned' | 'roles' | 'section' | 'country'
>;

/** Prefers the current profile over the copy that was made when the topic was saved. */
function toSubjectDto(subject: SubjectRow, viewer: Actor): TopicSubjectDto {
  const { user } = subject;
  return {
    type: subject.type,
    userId: subject.userId,
    name: (user && fullName(user)) || subject.name,
    section: user?.section || subject.section,
    country: user?.country || subject.country,
    avatarUrl: user?.avatarUrl ?? subject.avatarUrl,
    email: viewer.permissions.has('topics.manage') ? subject.email : null,
  };
}

export function toSummaryDto(topic: TopicRow, viewer: Actor, now: Date): TopicSummaryDto {
  return {
    id: topic.id,
    type: topic.type,
    name: topic.name,
    categoryId: topic.categoryId,
    category: { name: topic.category.name, color: topic.category.color as CategoryColor },
    eventId: topic.eventId,
    event: { name: topic.event.name },
    publishedSince: iso(topic.publishedSince),
    willOpenAt: topic.willOpenAt && topic.willOpenAt > now ? iso(topic.willOpenAt) : null,
    willCloseAt: iso(topic.willCloseAt),
    closedAt: iso(topic.closedAt),
    archivedAt: iso(topic.archivedAt),
    shouldBeLiveAt: iso(topic.shouldBeLiveAt),
    createdAt: iso(topic.createdAt),
    updatedAt: iso(topic.updatedAt),
    subjects: topic.subjects.map((subject) => toSubjectDto(subject, viewer)),
    numOfQuestions: topic._count.questions + topic._count.liveMessages,
    isDraft: isEntityDraft(topic, now),
    isClosed: isEntityClosed(topic, now),
  };
}

function toAnswerDto(answer: QuestionRow['answers'][number], viewer: Actor): AnswerDto {
  return {
    id: answer.id,
    questionId: answer.questionId,
    author: toUserSummary(answer.author),
    text: answer.text,
    createdAt: iso(answer.createdAt),
    updatedAt: iso(answer.updatedAt),
    numOfClaps: answer._count.claps,
    hasClapped: answer.claps.length > 0,
    isOwn: answer.authorUserId === viewer.id,
  };
}

export function toQuestionDto(
  question: QuestionRow,
  topic: Topic,
  viewer: Actor,
  now: Date,
): QuestionDto {
  const answers = question.answers.map((answer) => toAnswerDto(answer, viewer));
  return {
    id: question.id,
    topicId: question.topicId,
    author: toUserSummary(question.author),
    summary: question.summary,
    text: question.text,
    createdAt: iso(question.createdAt),
    updatedAt: iso(question.updatedAt),
    numOfUpvotes: question._count.upvotes,
    hasUpvoted: question.upvotes.length > 0,
    numOfClaps: answers.reduce((sum, answer) => sum + answer.numOfClaps, 0),
    answers,
    isOwn: question.authorUserId === viewer.id,
    canEdit:
      !viewer.isBanned &&
      canEditQuestion(
        { authorUserId: question.authorUserId, answerCount: answers.length },
        topic,
        { id: viewer.id, mayActForAll: viewer.permissions.has('topics.moderate') },
        now,
      ),
  };
}

/** Leaves out a question whose topic went back to being a draft. */
function toLinkedQuestion(
  question: LinkedQuestionRow | null,
  now: Date,
): LiveMessageEventDto['answeredIn'] {
  if (!question || isEntityDraft(question.topic, now)) return null;
  const { id, summary, topic } = question;
  return { id, summary, topic: { id: topic.id, name: topic.name } };
}

export function toReportDto(report: ReportRow, now: Date): LiveMessageReportDto {
  return {
    id: report.id,
    messageId: report.messageId,
    reporter: toUserSummary(report.reporter),
    question: toLinkedQuestion(report.question, now),
    note: report.note,
    createdAt: iso(report.createdAt),
  };
}

/** The only shape in which a live message leaves the server; it never names an anonymous author. */
export function toMessageEvent(message: MessageRow): LiveMessageEventDto {
  return {
    id: message.id,
    topicId: message.topicId,
    type: message.type,
    summary: message.summary,
    text: message.text,
    isAnonymous: message.isAnonymous,
    author: message.isAnonymous ? null : toUserSummary(message.author),
    completedAt: iso(message.completedAt),
    createdAt: iso(message.createdAt),
    numOfUpvotes: message._count.upvotes,
    answeredIn: toLinkedQuestion(message.answeredByQuestion, new Date()),
  };
}

export function toMessageDto(message: MessageRow, viewer: Actor): LiveMessageDto {
  return {
    ...toMessageEvent(message),
    isOwn: message.authorUserId === viewer.id,
    hasUpvoted: message.upvotes.length > 0,
    hasReported: message.reports.length > 0,
  };
}

export function toDraftDto(draft: UserDraft): DraftDto {
  return {
    id: draft.id,
    type: draft.type,
    refId: draft.refId,
    summary: draft.summary,
    text: draft.text,
    expiresAt: iso(draft.expiresAt),
    updatedAt: iso(draft.updatedAt),
  };
}
