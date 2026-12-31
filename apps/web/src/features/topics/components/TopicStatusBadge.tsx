import type { TopicSummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { topicStatus } from '../domain/topic';

const VARIANTS = {
  archived: 'warning',
  draft: 'secondary',
  scheduled: 'secondary',
  notOpenYet: 'secondary',
  open: 'success',
  closed: 'secondary',
} as const;

export function TopicStatusBadge({ topic }: { topic: TopicSummaryDto }) {
  const { t } = useTranslation();
  const status = topicStatus(topic);
  return (
    <Badge variant={VARIANTS[status]} isLive={status === 'open'}>
      {status === 'archived' ? t('common.archived') : t(`topics.status.${status}`)}
    </Badge>
  );
}
