import type { CommunicationSummaryDto } from '@ga-app/shared';
import { Pin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { apiUrl } from '@/lib/basePath';
import { cn } from '@/lib/cn';
import { formatDate, formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';

export function ArticleBadges({ article }: { article: CommunicationSummaryDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { isPinned, isDraft, isScheduled, archivedAt, date } = article;
  if (!isPinned && !isDraft && !isScheduled && !archivedAt) return null;
  return (
    <p className="flex flex-wrap gap-2">
      {isPinned && (
        <Badge variant="default">
          <Pin className="h-3 w-3" aria-hidden="true" />
          {t('news.pinned')}
        </Badge>
      )}
      {isDraft && <Badge variant="outline">{t('news.draft')}</Badge>}
      {isScheduled && (
        <Badge variant="outline">
          {t('news.scheduled', { time: formatDateTime(date, config.timezone) })}
        </Badge>
      )}
      {archivedAt && <Badge>{t('common.archived')}</Badge>}
    </p>
  );
}

export function Byline({ article }: { article: CommunicationSummaryDto }) {
  const { config } = usePublicConfig();
  const { date, authorName, eventName } = article;
  return (
    <p className="text-sm break-words text-muted-foreground">
      <time dateTime={date}>{formatDate(date, config.timezone)}</time>
      {[authorName, eventName].filter(Boolean).map((part) => `, ${part}`)}
    </p>
  );
}

/** `isLead` gives the newest article the full width, with a large picture. */
export function ArticleCard({
  article,
  isLead = false,
  headingLevel = 2,
}: {
  article: CommunicationSummaryDto;
  isLead?: boolean;
  headingLevel?: 2 | 3;
}) {
  const { id, name, brief, imageMediaId, thumbnailUrl } = article;
  const Heading = `h${headingLevel}` as const;
  // The small version is at most 600 pixels wide, which is not enough for the large picture
  const picture = isLead && imageMediaId ? apiUrl(`/media/images/${imageMediaId}`) : thumbnailUrl;
  return (
    <Card
      className={cn(
        'relative flex h-full flex-col overflow-hidden transition-colors hover:border-primary',
        isLead && picture && 'md:grid md:grid-cols-2',
      )}
    >
      {picture && (
        <img
          src={picture}
          alt=""
          className={cn('h-44 w-full object-cover', isLead && 'sm:h-64 md:h-full md:max-h-96')}
        />
      )}
      <div className={cn('space-y-2 p-4', isLead && 'sm:p-6')}>
        <ArticleBadges article={article} />
        <Heading className={cn('font-semibold break-words', isLead ? 'text-2xl' : 'text-lg')}>
          <Link to={`/news/${id}`} className="after:absolute after:inset-0">
            {name}
          </Link>
        </Heading>
        <Byline article={article} />
        {brief && (
          <p className={cn('text-sm break-words', isLead ? 'sm:text-base' : 'line-clamp-3')}>
            {brief}
          </p>
        )}
      </div>
    </Card>
  );
}
