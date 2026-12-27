import type { TopicDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { FollowButton } from '@/components/notifications/FollowButton';
import { CategoryBadge } from '@/components/ui/badge';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { isTopicOpen, TopicStatusBadge } from './TopicStatusBadge';
import { useNextMoment } from './useNextMoment';

/** The name of a topic and what sets it apart, in the same order as its row in the list. */
export function TopicHeader({ topic }: { topic: TopicDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const nextMoment = useNextMoment();
  const time = (iso: string) => formatDateTime(iso, config.timezone);
  const facts = [
    topic.type === 'LIVE' && t('topics.types.LIVE'),
    topic.event.name,
    topic.shouldBeLiveAt && t('topics.live.plannedFor', { time: time(topic.shouldBeLiveAt) }),
    nextMoment(topic),
    topic.isClosed &&
      !topic.willOpenAt &&
      topic.acceptAnswersUntil &&
      t('topics.answersUntil', { time: time(topic.acceptAnswersUntil) }),
  ].filter(Boolean);
  return (
    <div className="flex flex-col items-start gap-4 sm:flex-row sm:justify-between">
      <div className="max-w-full min-w-0 space-y-2">
        <h1 className="text-2xl font-bold tracking-tight break-words text-foreground">
          {topic.name}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <CategoryBadge color={topic.category.color} name={topic.category.name} />
          {!isTopicOpen(topic) && <TopicStatusBadge topic={topic} />}
        </div>
        <p className="text-sm break-words text-muted-foreground">{facts.join(' · ')}</p>
      </div>
      {!topic.isDraft && <FollowButton type="topic" id={topic.id} />}
    </div>
  );
}
