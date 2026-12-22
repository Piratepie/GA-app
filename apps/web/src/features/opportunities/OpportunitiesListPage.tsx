import type { OpportunitySummaryDto } from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
import { useOpportunities } from './api';
import { ApplicationStatusBadge, OpportunityStatusBadge } from './components';

export function OpportunitiesListPage() {
  const { t } = useTranslation();
  const { isAdmin, isOpportunitiesManager } = useAuth();
  const errorMessage = useErrorMessage();
  const [filter, setFilter] = useState({ search: '', archivedFromYear: '', page: 1 });
  const search = useDebounced(filter.search.trim());
  const { data, error, isLoading } = useOpportunities({ ...filter, search });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t('opportunities.title')}</h1>
        {(isAdmin || isOpportunitiesManager) && (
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
            onChange={(event) => setFilter({ ...filter, search: event.target.value, page: 1 })}
          />
        </Field>
        <Field id="opportunities-year" label={t('opportunities.show')}>
          <Select
            id="opportunities-year"
            value={filter.archivedFromYear}
            onChange={(event) =>
              setFilter({ ...filter, archivedFromYear: event.target.value, page: 1 })
            }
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
      <ul className="grid gap-3">
        {data?.opportunities.map((opportunity) => (
          <li key={opportunity.id}>
            <OpportunityCard opportunity={opportunity} />
          </li>
        ))}
      </ul>
      {data && <Pagination meta={data} onPageChange={(page) => setFilter({ ...filter, page })} />}
    </div>
  );
}

function OpportunityCard({ opportunity }: { opportunity: OpportunitySummaryDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  return (
    <Card className="relative space-y-2 p-4 transition-colors hover:border-primary">
      <div className="flex flex-wrap gap-2">
        <OpportunityStatusBadge opportunity={opportunity} />
        {opportunity.myApplicationStatus && (
          <ApplicationStatusBadge status={opportunity.myApplicationStatus} />
        )}
      </div>
      <h2 className="font-semibold break-words">
        <Link to={`/opportunities/${opportunity.id}`} className="after:absolute after:inset-0">
          {opportunity.name}
        </Link>
      </h2>
      {!opportunity.isClosed && opportunity.willCloseAt && (
        <p className="text-sm text-muted-foreground">
          {t('opportunities.applyUntil', {
            time: formatDateTime(opportunity.willCloseAt, config.timezone),
          })}
        </p>
      )}
      {opportunity.numOfApplications !== undefined && (
        <p className="text-sm text-muted-foreground">
          {t('opportunities.applicationCount', { count: opportunity.numOfApplications })}
        </p>
      )}
    </Card>
  );
}
