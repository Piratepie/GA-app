import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useArticles } from './api';
import { ArticleCard } from './components';

/** The newest articles, for the dashboard. */
export function LatestNews() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { data, error, isLoading } = useArticles({ pageSize: '3' });
  const [lead, ...rest] = data?.communications ?? [];
  return (
    <section aria-labelledby="latest-news" className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 id="latest-news" className="text-xl font-bold">
          {t('news.latest')}
        </h2>
        <Link to="/news" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          {t('news.all')}
        </Link>
      </div>
      {isLoading && <Skeleton className="h-40 w-full" />}
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {data && !lead && <p className="py-2 text-sm text-muted-foreground">{t('news.empty')}</p>}
      {lead && <ArticleCard article={lead} isLead headingLevel={3} />}
      {rest.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2">
          {rest.map((article) => (
            <li key={article.id}>
              <ArticleCard article={article} headingLevel={3} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
