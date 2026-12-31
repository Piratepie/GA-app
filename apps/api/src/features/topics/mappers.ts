import {
  type CategoryColor,
  type DraftDto,
  isEntityClosed,
  isEntityDraft,
  type PostDto,
  type PostEventDto,
  type TopicSubjectDto,
  type TopicSummaryDto,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { fullName, toUserSummary, type UserSummaryRow } from '../../core/db/users.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import type { UserDraft } from '../../generated/prisma/client.js';
import type { PostRow, SubjectRow, TopicRow } from './repository.js';

export type Actor = Pick<CurrentUser, 'id' | 'permissions' | 'isBanned'>;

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
    numOfQuestions: topic._count.posts,
    isDraft: isEntityDraft(topic, now),
    isClosed: isEntityClosed(topic, now),
  };
}

/** When the time in the room is over, as the chair planned it now. */
export function topicEnd({ agendaItems: [item], willCloseAt }: TopicRow): Date | null {
  return item?.startedAt && item.minutes
    ? new Date(item.startedAt.getTime() + item.minutes * 60_000)
    : willCloseAt;
}

type AnswerRow = PostRow['answers'][number];

/** Who wrote it, or nobody when it is anonymous. Everything that shows an author goes through here. */
export const authorOf = <T extends UserSummaryRow>(post: { isAnonymous: boolean; author: T }) =>
  post.isAnonymous ? null : post.author;

/** What an answer has in common with a question. */
function toFields(post: PostRow | AnswerRow) {
  const author = authorOf(post);
  return {
    id: post.id,
    topicId: post.topicId,
    parentId: post.parentId,
    kind: post.kind,
    author: author && toUserSummary(author),
    summary: post.summary,
    text: post.text,
    numOfReactions: post._count.reactions,
    createdAt: iso(post.createdAt),
    updatedAt: iso(post.updatedAt),
  };
}

/** The question that asks the same. One in a topic that went back to being a draft stays hidden. */
function toOriginal({ topicId, sameAs }: PostRow, now: Date): PostEventDto['sameAs'] {
  if (!sameAs || (sameAs.topic.id !== topicId && isEntityDraft(sameAs.topic, now))) return null;
  const { id, summary, topic } = sameAs;
  return { id, summary: summary ?? '', topic: { id: topic.id, name: topic.name } };
}

const toQuestionFields = (post: PostRow, now: Date) => ({
  isProcedural: post.isProcedural,
  isDiscussed: post.discussedAt !== null,
  completedAt: iso(post.completedAt),
  sameAs: toOriginal(post, now),
});

const ofViewer = (post: PostRow | AnswerRow, viewer: Actor) => ({
  isOwn: post.authorUserId === viewer.id,
  hasReacted: post.reactions.length > 0,
});

/** For every open screen, so without anything about one person. */
export function toPostEvent(post: PostRow, now: Date): PostEventDto {
  return {
    ...toFields(post),
    ...toQuestionFields(post, now),
    answers: post.answers.map(toFields),
  };
}

export function toPostDto(post: PostRow, viewer: Actor, now: Date): PostDto {
  return {
    ...toFields(post),
    ...toQuestionFields(post, now),
    ...ofViewer(post, viewer),
    answers: post.answers.map((answer) => ({ ...toFields(answer), ...ofViewer(answer, viewer) })),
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
