import type { TopicSummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { topicStatus } from '../domain/topic';

const COLOURS = {
  archived: 'bg-esn-orange text-black',
  draft: 'bg-track text-foreground',
  scheduled: 'bg-track text-foreground',
  notOpenYet: 'bg-track text-foreground',
  open: 'bg-esn-green text-black',
  closed: 'bg-track text-foreground',
} as const;

export function TopicStatusBadge({ topic }: { topic: TopicSummaryDto }) {
  const { t } = useTranslation();
  const status = topicStatus(topic);
  return (
    <Badge className={COLOURS[status]}>
      {status === 'archived' ? t('common.archived') : t(`topics.status.${status}`)}
    </Badge>
  );
}
