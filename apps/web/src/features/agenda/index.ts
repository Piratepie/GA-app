import { lazy } from 'react';
import { loadWithRetry } from '@/lib/lazyPage';

export { HappeningNow } from './HappeningNow';

/** How long the agenda item of a topic takes, for the page of that topic. */
export const TopicItemClock = lazy(async () => {
  const { TopicItemClock: component } = await loadWithRetry(() => import('./TopicItemClock'));
  return { default: component };
});
