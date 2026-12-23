import type { TopicSummaryDto } from '@ga-app/shared';
import { Radio } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge, CategoryBadge } from '@/components/ui/badge';

export function TopicBadges({ topic }: { topic: TopicSummaryDto }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <CategoryBadge color={topic.category.color} name={topic.category.name} />
      <Badge variant="outline">{topic.event.name}</Badge>
      {topic.type === 'LIVE' && (
        <Badge variant="outline">
          <Radio className="h-3 w-3" aria-hidden="true" />
          {t('topics.types.LIVE')}
        </Badge>
      )}
      <TopicStatusBadge topic={topic} />
    </div>
  );
}

export function TopicStatusBadge({ topic }: { topic: TopicSummaryDto }) {
  const { t } = useTranslation();
  if (topic.archivedAt) return <Badge>{t('common.archived')}</Badge>;
  if (topic.isDraft) {
    return (
      <Badge>
        {topic.publishedSince ? t('topics.status.scheduled') : t('topics.status.draft')}
      </Badge>
    );
  }
  return topic.isClosed ? (
    <Badge>{t('topics.status.closed')}</Badge>
  ) : (
    <Badge variant="success">{t('topics.status.open')}</Badge>
  );
}
