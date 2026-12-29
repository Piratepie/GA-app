import type { PaginationMeta } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Page } from '@/components/layout/Page';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterPanel } from '@/components/ui/filter-panel';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Pagination } from '@/components/ui/pagination';
import { PageHeader } from './PageHeader';

/** Finds anything of one kind, also what is old: a search field, filters and the results. */
export function SearchPage({
  id,
  title,
  back,
  search,
  onSearch,
  activeFilters,
  filters,
  error,
  results,
  meta,
  onPageChange,
}: {
  /** Goes before the names of the fields. */
  id: string;
  title: string;
  back: { to: string; label: string };
  search: string;
  onSearch: (search: string) => void;
  /** The values of the filters; those that are not empty are counted. */
  activeFilters: readonly (string | boolean)[];
  filters: ReactNode;
  error: unknown;
  /** Undefined while they are loading, and null when nothing was found. */
  results: ReactNode | undefined;
  meta?: PaginationMeta | undefined;
  onPageChange?: (page: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Page>
      <PageHeader title={title} back={back} />
      <div>
        <FilterPanel id={`${id}-search`} search={search} onSearch={onSearch} active={activeFilters}>
          {filters}
        </FilterPanel>
        {results === undefined ? (
          <NotLoaded error={error} className="h-48" />
        ) : (
          (results ?? <EmptyState>{t('common.noResults')}</EmptyState>)
        )}
      </div>
      {meta && onPageChange && (
        <Pagination meta={meta} onPageChange={(page) => onPageChange(String(page))} />
      )}
    </Page>
  );
}
