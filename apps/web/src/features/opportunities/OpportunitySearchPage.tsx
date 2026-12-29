import { useTranslation } from 'react-i18next';
import { SearchPage } from '@/components/layout/SearchPage';
import { SelectField } from '@/components/ui/fields';
import { useDebounced } from '@/lib/useDebounced';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { OpportunityDirectory } from './OpportunityDirectory';
import { useOpportunities } from './queries';

/** Finds any opportunity, also archived ones. The opportunities screen itself has only current ones. */
export function OpportunitySearchPage() {
  const { t } = useTranslation();
  const [filter, change] = useUrlFilter({ search: '', archivedFromYear: '', page: '1' });
  const search = useDebounced(filter.search.trim());
  const { data, error } = useOpportunities({ ...filter, search });

  return (
    <SearchPage
      id="opportunities"
      title={t('opportunities.searchAll')}
      back={{ to: '/opportunities', label: t('opportunities.title') }}
      search={filter.search}
      onSearch={(value) => change({ search: value })}
      activeFilters={[filter.archivedFromYear]}
      filters={
        <SelectField
          id="opportunities-year"
          label={t('opportunities.show')}
          value={filter.archivedFromYear}
          options={[
            { id: '', name: t('opportunities.current') },
            ...(data?.archivedYears ?? []).map((year) => ({
              id: String(year),
              name: t('opportunities.archivedFrom', { year }),
            })),
          ]}
          onChange={(archivedFromYear) => change({ archivedFromYear })}
        />
      }
      error={error}
      results={
        data &&
        (data.opportunities.length > 0 ? (
          <OpportunityDirectory opportunities={data.opportunities} />
        ) : null)
      }
      meta={data}
      onPageChange={(page) => change({ page })}
    />
  );
}
