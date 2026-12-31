export { useCurrentVotes, usePendingVotes, useVotingSession } from './queries';

import { lazy } from 'react';
import { loadWithRetry } from '@/lib/lazyPage';

export { PendingVotesBanner } from './components/PendingVotesBanner';

/** Loaded on demand, because the home page only needs the banner. */
export const VotingSession = lazy(async () => {
  const { VotingSession: component } = await loadWithRetry(() => import('./VotingSessionPage'));
  return { default: component };
});
export const RunningVotes = lazy(async () => {
  const { RunningVotes: component } = await loadWithRetry(
    () => import('./components/RunningVotes'),
  );
  return { default: component };
});
export const ProjectorVote = lazy(async () => {
  const { ProjectorVote: component } = await loadWithRetry(
    () => import('./components/ProjectorVote'),
  );
  return { default: component };
});
export { BallotResult } from './components/ResultsView';
