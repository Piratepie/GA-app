import { useContext, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CoveredPage } from './coveredPage';
import { useDebounced } from './useDebounced';

type Filter = Record<string, string>;

function toParams(filter: Filter, defaults: Filter): URLSearchParams {
  return new URLSearchParams(
    Object.entries(filter).filter(([key, value]) => value !== defaults[key]),
  );
}

/**
 * Filters of a list, kept in the address bar: going back from an item, reloading and sharing the
 * link all show the same list. The address follows with a small delay, because browsers refuse
 * very frequent changes. In a list with pages, another filter starts at the first page again.
 */
export function useUrlFilter<T extends Filter>(
  defaults: T,
): [filter: T, change: (patch: Partial<T>) => void] {
  const [params, setParams] = useSearchParams();
  const isCovered = useContext(CoveredPage);
  const [filter, setFilter] = useState<T>(() => {
    const known = [...params].filter(([key]) => Object.hasOwn(defaults, key));
    return { ...defaults, ...Object.fromEntries(known) };
  });

  const address = useDebounced(toParams(filter, defaults).toString());
  useEffect(() => {
    if (!isCovered && window.location.search.replace('?', '') !== address) {
      setParams(address, { replace: true });
    }
  }, [address, isCovered, setParams]);

  const firstPage = Object.hasOwn(defaults, 'page') ? { page: defaults.page } : {};
  return [filter, (patch) => setFilter({ ...filter, ...firstPage, ...patch })];
}
