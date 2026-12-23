import { fullName } from '../../core/db/users.js';
import type { SendEmailJob } from '../../core/jobs/queue.js';
import { queueEmails, webUrl } from '../../core/mail/notifications.js';
import type { AppDeps } from '../../types.js';
import { DashboardRepository } from './repository.js';

export const NOTIFICATIONS_JOB = 'dashboard-notifications';

type Announcement = Pick<SendEmailJob, 'templateKey'> & {
  title: string;
  detail: string;
  path: string;
};

/** E-mails everybody who wants e-mail about the communications and deadlines that are due. */
export async function sendDueNotifications(deps: AppDeps, now = new Date()): Promise<void> {
  const repo = new DashboardRepository(deps.prisma);
  const [communications, deadlines, { timezone }] = await Promise.all([
    repo.claimDueCommunications(now),
    repo.claimDueDeadlines(now),
    deps.prisma.appConfiguration.findUniqueOrThrow({
      where: { id: 1 },
      select: { timezone: true },
    }),
  ]);
  const formatter = new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: timezone,
  });
  const announcements: Announcement[] = [
    ...communications.map(({ id, name, brief }) => ({
      templateKey: 'notify-new-communication' as const,
      title: name,
      detail: brief,
      path: `/communications/${id}`,
    })),
    ...deadlines.map(({ name, at, target, action }) => ({
      templateKey: 'notify-upcoming-deadline' as const,
      title: name,
      detail: [`${formatter.format(at)} (${timezone})`, target, action].filter(Boolean).join(' - '),
      path: '/dashboard',
    })),
  ];
  if (announcements.length === 0) return;

  const recipients = await repo.findRecipients();
  await queueEmails(
    deps,
    announcements.flatMap(({ templateKey, title, detail, path }) =>
      recipients.map((user) => ({
        to: user.email,
        templateKey,
        ...(user.preferredLocale ? { locale: user.preferredLocale } : {}),
        variables: { user: fullName(user), title, detail, url: webUrl(deps, path) },
      })),
    ),
  );
}

export async function registerDashboardJobs(deps: AppDeps): Promise<void> {
  await deps.jobs.schedule(NOTIFICATIONS_JOB, '* * * * *', () => sendDueNotifications(deps));
}
