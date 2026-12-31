import type { CommunicationSummaryDto } from '@ga-app/shared';
import { Pin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { formatDate, formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';

export function ArticleBadges({ article }: { article: CommunicationSummaryDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { isPinned, isDraft, isScheduled, archivedAt, date } = article;
  if (!isPinned && !isDraft && !isScheduled && !archivedAt) return null;
  return (
    <span className="flex flex-wrap gap-2">
      {isPinned && (
        <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <Pin className="size-4" aria-hidden="true" />
          {t('news.pinned')}
        </span>
      )}
      {isDraft && <Badge variant="secondary">{t('news.draft')}</Badge>}
      {isScheduled && (
        <Badge variant="secondary">
          {t('news.scheduled', { time: formatDateTime(date, config.timezone) })}
        </Badge>
      )}
      {archivedAt && <Badge>{t('common.archived')}</Badge>}
    </span>
  );
}

export function Byline({ article }: { article: CommunicationSummaryDto }) {
  const { config } = usePublicConfig();
  const { date, authorName, eventName, isDraft, isScheduled } = article;
  const attribution = [authorName, eventName].filter(Boolean).join(', ');
  const showDate = !isDraft && !isScheduled;
  if (!showDate && !attribution) return null;
  return (
    <p className="text-sm break-words text-muted-foreground">
      {showDate && <time dateTime={date}>{formatDate(date, config.timezone)}</time>}
      {showDate && attribution && ', '}
      {attribution}
    </p>
  );
}
