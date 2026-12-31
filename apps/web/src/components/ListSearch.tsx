import type { ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { ListControls } from '@/components/ui/rows';
import { Segments } from '@/components/ui/segments';

/** The controls above a list: a search field, and beside it which part of the list to show. */
export function ListSearch<T extends string>({
  label,
  filterLabel,
  search,
  onSearch,
  filter,
  filters,
  onFilter,
  leading,
  children,
}: {
  /** What it searches, such as "Search seats". */
  label: string;
  filterLabel: string;
  search: string;
  onSearch: (search: string) => void;
  filter: T;
  filters: readonly { id: T; label: string; count: number }[];
  onFilter: (filter: T) => void;
  /** In front of the search field, such as an `EventSwitcher`. */
  leading?: ReactNode;
  /** After the filters, such as how many there are in all. */
  children?: ReactNode;
}) {
  return (
    <ListControls>
      {leading}
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        className="w-full sm:w-64"
        value={search}
        onChange={(event) => onSearch(event.target.value)}
      />
      {filters.length > 1 && (
        <Segments label={filterLabel} value={filter} options={filters} onChange={onFilter} />
      )}
      {children}
    </ListControls>
  );
}
