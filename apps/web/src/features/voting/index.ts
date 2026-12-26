export { usePendingVotes, useVotingSession } from './api';
export { useCurrentVotes } from './useCurrentVotes';

import { lazy } from 'react';
import { loadWithRetry } from '@/lib/lazyPage';

export { PendingVotesBanner } from './components/PendingVotesBanner';

/** Loaded on demand, because the dashboard only needs the banner. */
export const CurrentVote = lazy(async () => {
  const { CurrentVote: component } = await loadWithRetry(() => import('./components/CurrentVote'));
  return { default: component };
});
export { BallotResult } from './components/ResultsView';
