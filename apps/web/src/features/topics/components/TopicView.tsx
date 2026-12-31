import { type TopicDto, TopicType } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { AskInLiveTopic } from '../live/AskInLiveTopic';
import { Wall } from '../live/Wall';
import { AskInWriting } from '../standard/AskInWriting';
import { TopicCard } from './TopicCard';

/**
 * The view of a topic, on its own page and on Now: the topic with the buttons to take part at one
 * side, what people wrote at the other. Who manages it reads the same, with a button to edit it.
 */
export function TopicView({
  topic,
  pageTitle,
  before,
  details,
  after,
  children,
}: {
  topic: TopicDto;
  pageTitle?: string;
  /** What the page around it has above the topic. */
  before?: ReactNode;
  /** What it adds to the details of the topic. */
  details?: ReactNode;
  /** And below the buttons to take part. */
  after?: ReactNode;
  /** The written questions. A live topic brings its own wall. */
  children?: ReactNode;
}) {
  const isLive = topic.type === TopicType.LIVE;
  return (
    <div className="grid items-start gap-x-8 gap-y-5 lg:grid-cols-2">
      <div className="min-w-0 space-y-5">
        {before}
        <TopicCard topic={topic} pageTitle={pageTitle}>
          {details}
        </TopicCard>
        {isLive ? <AskInLiveTopic topic={topic} /> : <AskInWriting topic={topic} />}
        {after}
      </div>
      <div className="min-w-0">{isLive ? <Wall topic={topic} /> : children}</div>
    </div>
  );
}
