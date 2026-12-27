export { usePendingVotes, useVotingSession } from './api';
export { useCurrentVotes } from './useCurrentVotes';

import { lazy } from 'react';
import { loadWithRetry } from '@/lib/lazyPage';

export { PendingVotesBanner } from './components/PendingVotesBanner';

/** Loaded on demand, because the home page only needs the banner. */
export const CurrentVote = lazy(async () => {
  const { CurrentVote: component } = await loadWithRetry(() => import('./components/CurrentVote'));
  return { default: component };
});
export const ProjectorVote = lazy(async () => {
  const { ProjectorVote: component } = await loadWithRetry(
    () => import('./components/ProjectorVote'),
  );
  return { default: component };
});
export { BallotResult } from './components/ResultsView';
export { statusKey } from './components/SessionBadges';
