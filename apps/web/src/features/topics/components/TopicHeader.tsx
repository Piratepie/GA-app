import type { TopicDto } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/layout/PageHeader';
import { FollowButton } from '@/components/notifications/FollowButton';
import { CategoryBadge } from '@/components/ui/badge';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { isTopicOpen, TopicStatusBadge } from './TopicStatusBadge';
import { useNextMoment } from './useNextMoment';

/** The name of a topic and what sets it apart, in the same order as its row in the list. */
export function TopicHeader({ topic, children }: { topic: TopicDto; children?: ReactNode }) {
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
    <PageHeader
      title={topic.name}
      back={{ to: '/topics', label: t('topics.back') }}
      badges={
        <>
          <CategoryBadge color={topic.category.color} name={topic.category.name} />
          {!isTopicOpen(topic) && <TopicStatusBadge topic={topic} />}
        </>
      }
      actions={!topic.isDraft && <FollowButton type="topic" id={topic.id} />}
      intro={facts.join(' · ')}
    >
      {children}
    </PageHeader>
  );
}
