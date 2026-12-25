import type { OpportunitySummaryDto } from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { EntryList, EntryRow } from '@/components/ui/entry-list';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useDebounced } from '@/lib/useDebounced';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { useOpportunities } from './api';
import { ApplicationStatusBadge, OpportunityStatusBadge } from './components';

export function OpportunitiesListPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const errorMessage = useErrorMessage();
  const [filter, setFilter] = useUrlFilter({ search: '', archivedFromYear: '', page: '1' });
  const search = useDebounced(filter.search.trim());
  const { data, error, isLoading } = useOpportunities({ ...filter, search });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t('opportunities.title')}</h1>
        {can('opportunities.manage') && (
          <Link to="/opportunities/new" className={buttonVariants()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('opportunities.new')}
          </Link>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="opportunities-search" label={t('common.search')}>
          <Input
            id="opportunities-search"
            type="search"
            value={filter.search}
            onChange={(event) => setFilter({ search: event.target.value, page: '1' })}
          />
        </Field>
        <Field id="opportunities-year" label={t('opportunities.show')}>
          <Select
            id="opportunities-year"
            value={filter.archivedFromYear}
            onChange={(event) => setFilter({ archivedFromYear: event.target.value, page: '1' })}
          >
            <option value="">{t('opportunities.current')}</option>
            {data?.archivedYears.map((year) => (
              <option key={year} value={year}>
                {t('opportunities.archivedFrom', { year })}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {isLoading && <Skeleton className="h-48 w-full" />}
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {data?.opportunities.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {t('opportunities.empty')}
        </p>
      )}
      <EntryList>
        {data?.opportunities.map((opportunity) => (
          <li key={opportunity.id}>
            <OpportunityRow opportunity={opportunity} />
          </li>
        ))}
      </EntryList>
      {data && (
        <Pagination meta={data} onPageChange={(page) => setFilter({ page: String(page) })} />
      )}
    </div>
  );
}

function OpportunityRow({ opportunity }: { opportunity: OpportunitySummaryDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const time = (iso: string) => ({ time: formatDateTime(iso, config.timezone) });
  const isOpen = !opportunity.archivedAt && !opportunity.isDraft && !opportunity.isClosed;
  return (
    <EntryRow
      title={opportunity.name}
      to={`/opportunities/${opportunity.id}`}
      badges={
        <>
          {!isOpen && <OpportunityStatusBadge opportunity={opportunity} />}
          {opportunity.myApplicationStatus && (
            <ApplicationStatusBadge status={opportunity.myApplicationStatus} />
          )}
        </>
      }
      facts={[
        opportunity.isDraft &&
          opportunity.publishedSince &&
          t('publish.from', time(opportunity.publishedSince)),
        opportunity.willOpenAt && t('opportunities.applyFrom', time(opportunity.willOpenAt)),
        !opportunity.isClosed &&
          opportunity.willCloseAt &&
          t('opportunities.applyUntil', time(opportunity.willCloseAt)),
        opportunity.numOfApplications !== undefined &&
          t('opportunities.applicationCount', { count: opportunity.numOfApplications }),
      ]}
    />
  );
}
