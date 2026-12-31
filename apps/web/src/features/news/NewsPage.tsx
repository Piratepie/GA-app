import { Plus, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router';
import { HeaderLink } from '@/components/layout/HeaderLink';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { EmptyState } from '@/components/ui/empty-state';
import { NotLoaded } from '@/components/ui/not-loaded';
import { useAuth } from '@/lib/AuthContext';
import { Articles } from './Articles';
import { useArticles } from './queries';

/** As many as fit on a screen. */
const LATEST = '8';

export function NewsPage() {
  const [params] = useSearchParams();
  // Links from when the filters were on this page
  if (params.size > 0) return <Navigate to={`/news/search?${params}`} replace />;
  return <NewsFront />;
}

/** Only the latest news. Everything older is on the search page. */
export function NewsFront() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { data, error } = useArticles({ pageSize: LATEST });

  return (
    <Page>
      <PageHeader
        title={t('news.title')}
        actions={
          <>
            {can('news.manage') && (
              <HeaderLink to="/news/new" icon={Plus} label={t('news.new')} opensEditor />
            )}
            <HeaderLink
              to="/news/search"
              icon={Search}
              label={t('news.searchAll')}
              variant="outline"
            />
          </>
        }
      />
      {!data && <NotLoaded error={error} className="h-40" />}
      {data &&
        (data.communications.length > 0 ? (
          <Articles articles={data.communications} />
        ) : (
          <EmptyState>{t('news.empty')}</EmptyState>
        ))}
    </Page>
  );
}
