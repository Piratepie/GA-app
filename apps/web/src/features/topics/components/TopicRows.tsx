import { type TopicSummaryDto, TopicType } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Avatar } from '@/components/ui/avatar';
import { LiveDot, Rows, rowLink } from '@/components/ui/rows';
import { cn } from '@/lib/cn';
import { isTopicOpen } from '../domain/topic';
import { CategoryLabel } from './CategoryLabel';
import { TopicStatusBadge } from './TopicStatusBadge';
import { useNextMoment } from './useNextMoment';

/** Shown next to each other; the others are counted. */
const MAX_FACES = 3;

/** Topics in columns: what, which kind, about whom, what goes on, and whether it is open. */
export function TopicRows({
  topics,
  showEvent = true,
}: {
  topics: readonly TopicSummaryDto[];
  /** Leave out where all topics are of the same event. */
  showEvent?: boolean;
}) {
  const { t } = useTranslation();
  const columns = showEvent
    ? 'lg:grid-cols-[minmax(0,1fr)_10rem_10rem_9rem_10rem_7rem]'
    : 'lg:grid-cols-[minmax(0,1fr)_11rem_10rem_12rem_7rem]';
  const names = [
    t('topics.columns.topic'),
    t('topics.columns.category'),
    showEvent && t('topics.columns.event'),
    t('topics.columns.about'),
    t('topics.columns.activity'),
    t('topics.columns.status'),
  ].filter((name) => name !== false);
  return (
    <Rows items={topics} names={names} columns={columns}>
      {(topic) => <TopicCells topic={topic} showEvent={showEvent} />}
    </Rows>
  );
}

function TopicCells({ topic, showEvent }: { topic: TopicSummaryDto; showEvent: boolean }) {
  const { t } = useTranslation();
  const nextMoment = useNextMoment();
  const isLiveNow = topic.type === TopicType.LIVE && isTopicOpen(topic);
  const people = topic.subjects.map((subject) => subject.name).join(', ');
  const activity = [
    topic.type === TopicType.STANDARD && t('topics.questionCount', { count: topic.numOfQuestions }),
    nextMoment(topic),
  ].filter(Boolean);
  return (
    <>
      <h2 className="min-w-0 flex-1 basis-[calc(100%-7rem)] text-base font-bold wrap-anywhere max-lg:order-first">
        {isLiveNow && <LiveDot />}
        <Link
          to={`/topics/${topic.id}/${topic.type === TopicType.LIVE ? 'live' : 'standard'}`}
          className={rowLink}
        >
          {topic.name}
        </Link>
      </h2>
      <div className="min-w-0">
        <CategoryLabel category={topic.category} />
      </div>
      {showEvent && <p className="min-w-0 text-sm wrap-anywhere">{topic.event.name}</p>}
      <div className={cn('flex min-w-0 items-center gap-1', !people && 'max-lg:hidden')}>
        {topic.subjects.slice(0, MAX_FACES).map((subject) => (
          <span key={subject.name} title={subject.name} className="relative">
            <Avatar name={subject.name} className="size-7 text-xs" />
          </span>
        ))}
        <span
          className={topic.subjects.length === 1 ? 'ms-1 min-w-0 text-sm wrap-anywhere' : 'sr-only'}
        >
          {people}
        </span>
        {topic.subjects.length > MAX_FACES && (
          <span aria-hidden="true" className="text-sm text-muted-foreground">
            +{topic.subjects.length - MAX_FACES}
          </span>
        )}
      </div>
      <p className="min-w-0 text-sm text-muted-foreground">
        {isLiveNow && <b className="text-esn-pink-text">{t('topics.liveNow')}</b>}
        {isLiveNow && activity.length > 0 && ' · '}
        {activity.join(' · ')}
      </p>
      <div className="max-lg:order-first">
        <TopicStatusBadge topic={topic} />
      </div>
    </>
  );
}
