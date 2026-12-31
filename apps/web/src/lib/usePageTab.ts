import { useSearchParams } from 'react-router';

/**
 * The open tab of a page, kept in the address, so that reloading and sharing a link show the same
 * one. The tab that opens by itself has no address of its own.
 */
export function usePageTab(
  tabs: readonly { id: string }[],
  initial = tabs[0]?.id ?? '',
): [tab: string, open: (tab: string) => void] {
  const [params, setParams] = useSearchParams();
  const tab = tabs.find(({ id }) => id === params.get('tab'))?.id ?? initial;
  return [tab, (next) => setParams(next === initial ? {} : { tab: next }, { replace: true })];
}
