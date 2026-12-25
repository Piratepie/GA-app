import type { AppDeps } from '../../types.js';

/** For a job that runs every minute anyway: makes it run at the chosen moment as well. */
export async function planJob(
  deps: Pick<AppDeps, 'jobs' | 'logger'>,
  job: string,
  at: Date | null | undefined,
): Promise<void> {
  if (!at || at < new Date()) return;
  try {
    await deps.jobs.runAt(job, at);
  } catch (err) {
    deps.logger.warn({ err, job }, 'Could not plan a job; its next run will do the work');
  }
}
