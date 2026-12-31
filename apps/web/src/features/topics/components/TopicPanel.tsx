import { type TopicDto, TopicType } from '@ga-app/shared';
import { type ReactNode, useState } from 'react';
import { NotLoaded } from '@/components/ui/not-loaded';
import { useStandardTopicUpdates, useTopic } from '../queries';
import { ALL_QUESTIONS, QuestionList } from '../standard/QuestionList';
import { TopicView } from './TopicView';

/** The view of a topic inside a page about something else. */
export function TopicPanel({
  topicId,
  pageTitle,
  before,
  details,
  after,
}: {
  topicId: string;
  /** A topic with the same name does not repeat it. */
  pageTitle: string;
  before: ReactNode;
  details: ReactNode;
  after: ReactNode;
}) {
  const { data: topic, error } = useTopic(topicId);
  if (!topic) {
    return (
      <div className="max-w-3xl space-y-5">
        {before}
        {details}
        <NotLoaded error={error} className="h-40" />
        {after}
      </div>
    );
  }
  return (
    <TopicView topic={topic} pageTitle={pageTitle} before={before} details={details} after={after}>
      {topic.type === TopicType.STANDARD && <WrittenQuestions topic={topic} />}
    </TopicView>
  );
}

function WrittenQuestions({ topic }: { topic: TopicDto }) {
  useStandardTopicUpdates(topic.id);
  const [filter, setFilter] = useState(ALL_QUESTIONS);
  return (
    <QuestionList
      topic={topic}
      filter={filter}
      onFilter={(patch) => setFilter({ ...filter, ...patch })}
    />
  );
}
