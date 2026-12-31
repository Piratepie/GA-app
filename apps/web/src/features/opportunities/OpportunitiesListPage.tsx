import { Plus, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router';
import { HeaderLink } from '@/components/layout/HeaderLink';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { EmptyState } from '@/components/ui/empty-state';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Pagination } from '@/components/ui/pagination';
import { useAuth } from '@/lib/AuthContext';
import { OpportunityDirectory } from './OpportunityDirectory';
import { useOpportunities } from './queries';

/** Only the current opportunities. Archived ones are on the search page. */
export function OpportunitiesListPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const page = params.get('page') ?? '1';
  const { data, error } = useOpportunities({ search: '', archivedFromYear: '', page });

  // Links from when the filters were on this page
  if (params.has('search') || params.has('archivedFromYear')) {
    return <Navigate to={`/opportunities/search?${params}`} replace />;
  }

  return (
    <Page>
      <PageHeader
        title={t('opportunities.title')}
        actions={
          <>
            {can('opportunities.create') && (
              <HeaderLink
                to="/opportunities/new"
                icon={Plus}
                label={t('opportunities.new')}
                opensEditor
              />
            )}
            <HeaderLink
              to="/opportunities/search"
              icon={Search}
              label={t('opportunities.searchAll')}
              variant="outline"
            />
          </>
        }
      />
      {!data && <NotLoaded error={error} className="h-40" />}
      {data?.opportunities.length === 0 && <EmptyState>{t('opportunities.empty')}</EmptyState>}
      {data && data.opportunities.length > 0 && (
        <OpportunityDirectory opportunities={data.opportunities} />
      )}
      {data && (
        <Pagination meta={data} onPageChange={(page) => setParams({ page: String(page) })} />
      )}
    </Page>
  );
}
