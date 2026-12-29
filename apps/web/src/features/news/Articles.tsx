import type { CommunicationSummaryDto } from '@ga-app/shared';
import { Newspaper } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Cell, Rows, RowTitle } from '@/components/ui/rows';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { ArticleBadges } from './components';

/** Articles in columns: what, about which event, by whom and when. A line opens its article above the page. */
export function Articles({ articles }: { articles: readonly CommunicationSummaryDto[] }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const hasPictures = articles.some(({ thumbnailUrl }) => thumbnailUrl);
  return (
    <Rows
      items={articles}
      names={[
        t('news.columns.article'),
        t('dashboard.event'),
        t('news.author'),
        t('news.columns.date'),
      ]}
      columns="lg:grid-cols-[minmax(0,1fr)_12rem_10rem_10rem]"
    >
      {(article) => (
        <>
          <RowTitle
            opensWindow
            to={`/news/${article.id}`}
            leading={hasPictures && <Picture url={article.thumbnailUrl} />}
            note={article.brief}
            badges={<ArticleBadges article={article} />}
          >
            {article.name}
          </RowTitle>
          <Cell>{article.eventName}</Cell>
          <Cell>{article.authorName}</Cell>
          <Cell>
            {!article.isDraft && !article.isScheduled && (
              <time dateTime={article.date}>{formatDate(article.date, config.timezone)}</time>
            )}
          </Cell>
        </>
      )}
    </Rows>
  );
}

/** Every article gets the same room, so that the titles stand below each other. */
function Picture({ url }: { url: string | null }) {
  const size = 'h-16 w-24 shrink-0 rounded-control bg-workspace';
  if (url) return <img src={url} alt="" className={`${size} object-cover`} />;
  return (
    <span className={`${size} grid place-items-center text-muted-foreground`} aria-hidden="true">
      <Newspaper className="size-6" />
    </span>
  );
}
