import { Briefcase, Plus, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useOpportunities } from './api';
import { OpportunityRows } from './OpportunityRows';

/** Only the current opportunities. Archived ones are on the search page. */
export function OpportunitiesListPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const errorMessage = useErrorMessage();
  const [params, setParams] = useSearchParams();
  const page = params.get('page') ?? '1';
  const { data, error, isLoading } = useOpportunities({ search: '', archivedFromYear: '', page });

  // Links from when the filters were on this page
  if (params.has('search') || params.has('archivedFromYear')) {
    return <Navigate to={`/opportunities/search?${params}`} replace />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('opportunities.title')}
        actions={
          can('opportunities.create') && (
            <Link to="/opportunities/new" className={buttonVariants()}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('opportunities.new')}
            </Link>
          )
        }
      />
      {isLoading && <Skeleton className="h-48 w-full" />}
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {data?.opportunities.length === 0 && (
        <EmptyState icon={Briefcase}>{t('opportunities.empty')}</EmptyState>
      )}
      {data && <OpportunityRows opportunities={data.opportunities} />}
      {data && (
        <Pagination meta={data} onPageChange={(page) => setParams({ page: String(page) })} />
      )}
      <Link to="/opportunities/search" className={buttonVariants({ variant: 'outline' })}>
        <Search className="h-4 w-4" aria-hidden="true" />
        {t('opportunities.searchAll')}
      </Link>
    </div>
  );
}
