export { useVotingSession } from './api';
export { useCurrentVotes } from './useCurrentVotes';

import { lazy } from 'react';
import { loadWithRetry } from '@/lib/lazyPage';

export { PendingVotesBanner } from './components/PendingVotesBanner';

/** Loaded on demand, because the dashboard only needs the banner. */
export const CurrentVotes = lazy(async () => {
  const { CurrentVotes: component } = await loadWithRetry(
    () => import('./components/CurrentVotes'),
  );
  return { default: component };
});
export { BallotResult } from './components/ResultsView';
