import { SearchX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebounced } from '@/lib/useDebounced';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { useOpportunities } from './api';
import { OpportunityRows } from './OpportunityRows';

/** Finds any opportunity, also archived ones. The opportunities screen itself has only current ones. */
export function OpportunitySearchPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [filter, setFilter] = useUrlFilter({ search: '', archivedFromYear: '', page: '1' });
  const search = useDebounced(filter.search.trim());
  const { data, error, isLoading } = useOpportunities({ ...filter, search });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('opportunities.searchAll')}
        back={{ to: '/opportunities', label: t('opportunities.title') }}
      />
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
        <EmptyState icon={SearchX}>{t('common.noResults')}</EmptyState>
      )}
      {data && <OpportunityRows opportunities={data.opportunities} />}
      {data && (
        <Pagination meta={data} onPageChange={(page) => setFilter({ page: String(page) })} />
      )}
    </div>
  );
}
