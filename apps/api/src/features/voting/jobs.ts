import type { AppDeps } from '../../types.js';
import { OPEN_PLANNED_VOTES_JOB, openPlannedVotes } from './planned-opening.js';
import { eraseVoteTrails } from './vote-trails.js';

export async function registerVotingJobs(deps: AppDeps): Promise<void> {
  await deps.jobs.schedule('voting-erase-trails', '* * * * *', () => eraseVoteTrails(deps));
  await deps.jobs.schedule(OPEN_PLANNED_VOTES_JOB, '* * * * *', () => openPlannedVotes(deps));
}
