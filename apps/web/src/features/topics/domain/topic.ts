import { type TopicSummaryDto, TopicType } from '@ga-app/shared';

/** As in the address bar: plain text, where an empty value means "do not filter". */
export interface TopicListFilter {
  search: string;
  type?: string;
  categoryId?: string;
  eventId?: string;
  archived?: string;
  sort?: string;
  page?: string;
  pageSize?: number;
}

export type TopicAction = 'open' | 'close' | 'archive' | 'unarchive' | 'duplicate';

export function isTopicOpen(topic: Pick<TopicSummaryDto, 'archivedAt' | 'isDraft' | 'isClosed'>) {
  return !topic.archivedAt && !topic.isDraft && !topic.isClosed;
}

export function topicStatus(topic: TopicSummaryDto) {
  if (topic.archivedAt) return 'archived';
  if (topic.isDraft) return topic.publishedSince ? 'scheduled' : 'draft';
  if (topic.isClosed) return topic.willOpenAt ? 'notOpenYet' : 'closed';
  return 'open';
}

/** Whether people can take part in it, now or once it opens by itself. */
export function isOpenOrPlanned(topic: TopicSummaryDto): boolean {
  return ['open', 'notOpenYet'].includes(topicStatus(topic));
}

interface ShownTopics {
  name: string;
  categoryId: string;
  /** Empty for all, or else only the ones that are open, or only the others. */
  state: string;
  sort?: TopicSort | null;
}

export interface TopicSort {
  by: 'name' | 'category' | 'questions' | 'date';
  direction: 'up' | 'down';
}

const COMPARE: Record<TopicSort['by'], (a: TopicSummaryDto, b: TopicSummaryDto) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  category: (a, b) => a.category.name.localeCompare(b.category.name),
  questions: (a, b) => a.numOfQuestions - b.numOfQuestions,
  date: (a, b) => (topicMoment(a)?.at ?? '').localeCompare(topicMoment(b)?.at ?? ''),
};

/** The first click on a column sorts it up, the second down, and the third brings the usual order back. */
export function nextSort(
  sort: TopicSort | null | undefined,
  by: TopicSort['by'],
): TopicSort | null {
  if (sort?.by !== by) return { by, direction: 'up' };
  return sort.direction === 'up' ? { by, direction: 'down' } : null;
}

/** Unless people sort: what they can take part in now comes first, and of that the live ones. */
export function shownTopics(
  topics: readonly TopicSummaryDto[],
  { name, categoryId, state, sort }: ShownTopics,
): TopicSummaryDto[] {
  const rank = (topic: TopicSummaryDto) =>
    isTopicOpen(topic) ? (topic.type === TopicType.LIVE ? 0 : 1) : 2;
  const wanted = name.trim().toLowerCase();
  return topics
    .filter(
      (topic) =>
        topic.name.toLowerCase().includes(wanted) &&
        (!categoryId || topic.categoryId === categoryId) &&
        (!state || isTopicOpen(topic) === (state === 'open')),
    )
    .sort((a, b) =>
      sort ? COMPARE[sort.by](a, b) * (sort.direction === 'up' ? 1 : -1) : rank(a) - rank(b),
    );
}

/** A live topic that people can post in at this moment. */
export function isLiveNow(topic: TopicSummaryDto): boolean {
  return topic.type === TopicType.LIVE && isTopicOpen(topic);
}

/** The moment to show in a list: what happens next by itself, or else what happened last. */
export function topicMoment(topic: TopicSummaryDto) {
  const { willOpenAt, willCloseAt, closedAt, publishedSince, isClosed, isDraft } = topic;
  if (isDraft)
    return publishedSince
      ? ({ kind: 'publishes', at: publishedSince, isPast: false } as const)
      : null;
  if (willOpenAt) return { kind: 'opens', at: willOpenAt, isPast: false } as const;
  if (!isClosed && willCloseAt) return { kind: 'closes', at: willCloseAt, isPast: false } as const;
  if (isClosed && closedAt) return { kind: 'closed', at: closedAt, isPast: true } as const;
  return publishedSince ? ({ kind: 'published', at: publishedSince, isPast: true } as const) : null;
}

/** For each action the topics it does something for, so that a button only shows when it is of use. */
export function selectionActions(topics: readonly TopicSummaryDto[]) {
  const idsOf = (applies: (topic: TopicSummaryDto) => boolean) =>
    topics.filter(applies).map(({ id }) => id);
  return {
    open: idsOf((topic) => topic.isClosed && !topic.archivedAt),
    close: idsOf(isTopicOpen),
    archive: idsOf((topic) => !topic.archivedAt),
    unarchive: idsOf((topic) => topic.archivedAt !== null),
  };
}
