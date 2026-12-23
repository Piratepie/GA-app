import type { AppDeps } from '../../types.js';
import { toDate } from '../dates.js';
import { fullName } from '../db/users.js';
import type { SendEmailJob } from '../jobs/queue.js';
import { queueEmails, webUrl } from './notifications.js';

/** Fields for a row with a planned e-mail. A new moment in the future tells people (again). */
export function announcementPlan(notifyScheduledAt: string | null | undefined, now = new Date()) {
  const at = toDate(notifyScheduledAt);
  return { notifyScheduledAt: at, ...(at && at > now ? { notifiedAt: null } : {}) };
}

/** Finds rows with a planned e-mail that still has to go out. */
export const isAnnouncementDue = (now: Date) => ({
  notifiedAt: null,
  notifyScheduledAt: { lte: now },
});

/** The job runs every minute anyway. This makes it run at the chosen moment as well. */
export async function planAnnouncement(
  deps: Pick<AppDeps, 'jobs' | 'logger'>,
  job: string,
  at: Date | null,
): Promise<void> {
  if (!at || at < new Date()) return;
  try {
    await deps.jobs.runAt(job, at);
  } catch (err) {
    deps.logger.warn({ err }, 'Could not plan a notification; the next sweep sends it');
  }
}

export interface Announcement {
  templateKey: SendEmailJob['templateKey'];
  title: string;
  detail: string;
  path: string;
}

/** E-mails everybody who wants e-mail. */
export async function announceToEverybody(
  deps: Pick<AppDeps, 'prisma' | 'jobs' | 'logger' | 'env'>,
  announcements: readonly Announcement[],
): Promise<void> {
  if (announcements.length === 0) return;
  const recipients = await deps.prisma.user.findMany({
    where: { emailNotificationsEnabled: true, isBanned: false, email: { not: '' } },
    select: { email: true, firstName: true, lastName: true, preferredLocale: true },
  });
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
