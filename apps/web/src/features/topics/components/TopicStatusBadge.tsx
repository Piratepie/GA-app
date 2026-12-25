import type { TopicSummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';

export function isTopicOpen(topic: TopicSummaryDto) {
  return !topic.archivedAt && !topic.isDraft && !topic.isClosed;
}

/** Only for a topic that is not open: most are, so that needs no badge. */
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
  return <Badge>{t(topic.willOpenAt ? 'topics.status.notOpenYet' : 'topics.status.closed')}</Badge>;
}
