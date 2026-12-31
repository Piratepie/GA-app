import { dayIn, daysBefore } from '@ga-app/shared';
import type { GaEvent, PrismaClient } from '../generated/prisma/client.js';
import { isoDay } from './dates.js';

/** An event has a first day but no last one. No assembly takes longer than this. */
const LONGEST_ASSEMBLY_DAYS = 7;

/** The assembly that every screen shows when nobody chose one. Null when there are no events. */
export async function findCurrentEvent(prisma: PrismaClient): Promise<GaEvent | null> {
  const [config, events] = await Promise.all([
    prisma.appConfiguration.findUnique({ where: { id: 1 }, select: { timezone: true } }),
    prisma.gaEvent.findMany({ where: { archivedAt: null } }),
  ]);
  return currentEvent(events, dayIn(config?.timezone ?? 'UTC', new Date())) ?? null;
}

/**
 * The assembly that is going on, or else the next one, or else the last one. Events without a date
 * only count when none has a date; then the newest wins.
 */
export function currentEvent<T extends Pick<GaEvent, 'startsOn' | 'createdAt'>>(
  events: readonly T[],
  today: string,
): T | undefined {
  const newestFirst = [...events].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const dated = newestFirst
    .flatMap((event) => {
      const startsOn = isoDay(event.startsOn);
      return startsOn ? [{ event, startsOn }] : [];
    })
    .sort((a, b) => b.startsOn.localeCompare(a.startsOn));

  const started = dated.find(({ startsOn }) => startsOn <= today);
  if (started && started.startsOn > daysBefore(today, LONGEST_ASSEMBLY_DAYS)) return started.event;
  const next = dated.findLast(({ startsOn }) => startsOn > today);
  return (next ?? started)?.event ?? newestFirst[0];
}

/** Members can send in proposals and register delegates until the assembly begins. */
export function takesRegistrations(
  event: { startsOn: Date | null; archivedAt: Date | null },
  today: string,
): boolean {
  const startsOn = isoDay(event.startsOn);
  return !event.archivedAt && (startsOn === null || today < startsOn);
}
