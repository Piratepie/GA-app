import type { AgendaDto, AgendaItemDto } from '@ga-app/shared';
import { formatDate, formatPeriod } from '@/lib/dates';

type Planned = Pick<AgendaItemDto, 'startsAt' | 'minutes'>;

/**
 * When each item starts and ends: at the time the chair filled in, or else when the one before it
 * ends. These are plans. An item that takes longer changes nothing until the chair changes a time,
 * so that nobody comes back from a break at a time that moved without a decision.
 */
export function plannedTimes(
  items: readonly Planned[],
): { startsAt: string | null; endsAt: string | null }[] {
  let previousEnd: string | null = null;
  return items.map((item) => {
    const startsAt: string | null = item.startsAt ?? previousEnd;
    const endsAt =
      startsAt && item.minutes
        ? new Date(Date.parse(startsAt) + item.minutes * 60_000).toISOString()
        : null;
    previousEnd = endsAt;
    return { startsAt, endsAt };
  });
}

/** The current item, the one after it, and their planned times as text. */
export function currentAndNext(agenda: AgendaDto, timeZone: string) {
  const times = plannedTimes(agenda.items);
  const index = agenda.items.findIndex((item) => item.id === agenda.currentItemId);
  const nextIndex = agenda.items.findIndex((item, place) => place > index && !item.isDone);
  const currentTime = times[index];
  const nextStart = times[nextIndex]?.startsAt;
  // A time that has passed tells nobody when to be back.
  const isAhead = nextStart && Date.parse(nextStart) > Date.parse(agenda.now);
  const isToday = isAhead && formatDate(nextStart, timeZone) === formatDate(agenda.now, timeZone);
  return {
    index,
    current: agenda.items[index],
    currentTime:
      currentTime?.startsAt && formatPeriod(currentTime.startsAt, currentTime.endsAt, timeZone),
    next: agenda.items[nextIndex],
    nextTime: isAhead && formatPeriod(nextStart, null, timeZone, !isToday),
  };
}
