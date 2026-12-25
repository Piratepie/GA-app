import type { TopicSummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { CategoryBadge } from '@/components/ui/badge';
import { EntryList, EntryRow } from '@/components/ui/entry-list';
import { isTopicOpen, TopicStatusBadge } from './TopicStatusBadge';
import { useNextMoment } from './useNextMoment';

export function TopicRows({
  topics,
  showEvent = true,
}: {
  topics: readonly TopicSummaryDto[];
  /** Leave out where all topics are of the same event. */
  showEvent?: boolean;
}) {
  return (
    <EntryList>
      {topics.map((topic) => (
        <li key={topic.id}>
          <TopicRow topic={topic} showEvent={showEvent} />
        </li>
      ))}
    </EntryList>
  );
}

function TopicRow({ topic, showEvent }: { topic: TopicSummaryDto; showEvent: boolean }) {
  const { t } = useTranslation();
  const nextMoment = useNextMoment();
  const path = topic.type === 'LIVE' ? 'live' : 'standard';
  return (
    <EntryRow
      title={topic.name}
      to={`/topics/${topic.id}/${path}`}
      badges={
        <>
          {!isTopicOpen(topic) && <TopicStatusBadge topic={topic} />}
          <CategoryBadge color={topic.category.color} name={topic.category.name} />
        </>
      }
      facts={[
        topic.type === 'LIVE' && t('topics.types.LIVE'),
        showEvent && topic.event.name,
        topic.subjects.map((subject) => subject.name).join(', '),
        t('topics.questionCount', { count: topic.numOfQuestions }),
        nextMoment(topic),
      ]}
    />
  );
}
