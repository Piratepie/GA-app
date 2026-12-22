import type { AppDeps } from '../../types.js';
import { OpportunitiesRepository } from './repository.js';

/** Opportunities already behave as closed from `willCloseAt` on; this only records it. */
export async function registerOpportunityJobs(deps: AppDeps): Promise<void> {
  const repo = new OpportunitiesRepository(deps.prisma);
  await deps.jobs.schedule('opportunities-sweep', '* * * * *', () => repo.closeExpired(new Date()));
}
