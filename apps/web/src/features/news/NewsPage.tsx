import { Plus, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { ARTICLES_PER_PAGE, ArticleGrid } from './ArticleGrid';
import { useArticles } from './api';

/** Only the latest news. Everything older is on the search page. */
export function NewsPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const errorMessage = useErrorMessage();
  const [params] = useSearchParams();
  const { data, error, isLoading } = useArticles({ pageSize: ARTICLES_PER_PAGE });

  // Links from when the filters were on this page
  if (params.size > 0) return <Navigate to={`/news/search?${params}`} replace />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t('news.title')}</h1>
        {can('news.manage') && (
          <Link to="/news/new" className={buttonVariants()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('news.new')}
          </Link>
        )}
      </div>
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {isLoading && <Skeleton className="h-64 w-full" />}
      {data && <ArticleGrid articles={data.communications} emptyText={t('news.empty')} />}
      <Link to="/news/search" className={buttonVariants({ variant: 'outline' })}>
        <Search className="h-4 w-4" aria-hidden="true" />
        {t('news.searchAll')}
      </Link>
    </div>
  );
}
