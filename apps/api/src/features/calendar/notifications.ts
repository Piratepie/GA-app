import { announceToEverybody } from '../../core/mail/announcements.js';
import type { AppDeps } from '../../types.js';
import { type CalendarEntryRow, CalendarRepository } from './repository.js';

export const CALENDAR_REMINDERS_JOB = 'calendar-reminders';

/** E-mails everybody about the calendar entries whose reminder is due. */
export async function sendDueReminders(deps: AppDeps, now = new Date()): Promise<void> {
  const repo = new CalendarRepository(deps.prisma);
  const [entries, { timezone }] = await Promise.all([
    repo.claimDueReminders(now),
    repo.findSettings(),
  ]);
  await announceToEverybody(
    deps,
    entries.map((entry) => ({
      templateKey: 'notify-upcoming-deadline',
      title: entry.name,
      detail: [describeWhen(entry, timezone), entry.location, entry.target, entry.action]
        .filter(Boolean)
        .join(' - '),
      path: `/calendar/${entry.id}`,
    })),
  );
}

function describeWhen(
  entry: Pick<CalendarEntryRow, 'startsAt' | 'endsAt' | 'isAllDay'>,
  timezone: string,
): string {
  const format = new Intl.DateTimeFormat(
    'en-GB',
    entry.isAllDay
      ? { dateStyle: 'full', timeZone: 'UTC' }
      : { dateStyle: 'full', timeStyle: 'short', timeZone: timezone },
  );
  const when = entry.endsAt
    ? format.formatRange(entry.startsAt, entry.endsAt)
    : format.format(entry.startsAt);
  return entry.isAllDay ? when : `${when} (${timezone})`;
}

export async function registerCalendarJobs(deps: AppDeps): Promise<void> {
  await deps.jobs.schedule(CALENDAR_REMINDERS_JOB, '* * * * *', () => sendDueReminders(deps));
}
