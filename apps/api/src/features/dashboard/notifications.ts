import { announceToEverybody } from '../../core/mail/announcements.js';
import type { AppDeps } from '../../types.js';
import { DashboardRepository } from './repository.js';

export const NOTIFICATIONS_JOB = 'dashboard-notifications';

/** E-mails everybody about the articles that are due. */
export async function sendDueNotifications(deps: AppDeps, now = new Date()): Promise<void> {
  const communications = await new DashboardRepository(deps.prisma).claimDueCommunications(now);
  await announceToEverybody(
    deps,
    communications.map(({ id, name, brief }) => ({
      templateKey: 'notify-new-communication',
      title: name,
      detail: brief,
      path: `/news/${id}`,
    })),
  );
}

export async function registerDashboardJobs(deps: AppDeps): Promise<void> {
  await deps.jobs.schedule(NOTIFICATIONS_JOB, '* * * * *', () => sendDueNotifications(deps));
}
