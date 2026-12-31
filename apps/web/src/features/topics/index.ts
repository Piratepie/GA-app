import { lazy } from 'react';
import { loadWithRetry } from '@/lib/lazyPage';

/** The whole topic, for a page that shows it. */
export const Topic = lazy(async () => {
  const { Topic: component } = await loadWithRetry(() => import('./components/Topic'));
  return { default: component };
});
