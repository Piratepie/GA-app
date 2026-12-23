import type { AppDeps } from '../../types.js';
import { StatisticsRepository } from './repository.js';
import { StatisticsService } from './service.js';

export async function registerRetentionJob(deps: AppDeps): Promise<void> {
  const service = new StatisticsService(new StatisticsRepository(deps.prisma), deps);
  await deps.jobs.schedule('retention-cleanup', '30 3 * * *', async () => {
    await service.cleanUp();
  });
}
