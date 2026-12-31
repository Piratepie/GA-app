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

interface ShownTopics {
  name: string;
  categoryId: string;
  /** Empty for all, or else only the ones that are open, or only the others. */
  state: string;
}

/** What people can take part in now comes first, and of that the live ones. */
export function shownTopics(
  topics: readonly TopicSummaryDto[],
  { name, categoryId, state }: ShownTopics,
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
    .sort((a, b) => rank(a) - rank(b));
}
