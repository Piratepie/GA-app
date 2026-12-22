import { lazy } from 'react';
import { loadWithRetry } from '@/lib/lazyPage';

/** The chart library is large and only administrators need it. */
export const LazyEngagementStatistics = lazy(async () => {
  const { EngagementStatistics } = await loadWithRetry(() => import('./EngagementStatistics'));
  return { default: EngagementStatistics };
});
