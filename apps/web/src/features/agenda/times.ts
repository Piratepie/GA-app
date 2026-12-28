import type { AgendaDto, AgendaItemDto } from '@ga-app/shared';
import { formatDate, formatPeriod } from '@/lib/dates';

type Timed = Pick<AgendaItemDto, 'startsAt' | 'minutes'> &
  Partial<Pick<AgendaItemDto, 'id' | 'startedAt' | 'doneAt'>>;

/**
 * When each item starts and ends, as far as anybody knows now. An item starts when it really did,
 * else at the time the chair filled in, else when the one before it ends. So when an item takes
 * longer, those after it move along until the next time that was filled in. The end of an item that
 * has started does not move, because people come back from a break at that time.
 */
export function itemTimes(
  items: readonly Timed[],
  current?: { id: string | null; now: string },
): { startsAt: string | null; endsAt: string | null }[] {
  let previousEnd: string | null = null;
  return items.map((item) => {
    const startsAt: string | null = item.startedAt ?? item.startsAt ?? previousEnd;
    const endsAt =
      startsAt && item.minutes
        ? new Date(Date.parse(startsAt) + item.minutes * 60_000).toISOString()
        : null;
    // What comes after the current item cannot start in the past.
    const isLate = endsAt && current && item.id === current.id && endsAt < current.now;
    if (!item.doneAt) previousEnd = isLate ? current.now : endsAt;
    // An item that was done before its turn does not pull the ones after it forward.
    else if (!previousEnd || item.doneAt > previousEnd) previousEnd = item.doneAt;
    // Nothing starts in the past during a break either. That ends with the day.
    const isBreak = current?.id === null && item.doneAt?.slice(0, 10) === current.now.slice(0, 10);
    if (isBreak && previousEnd && previousEnd < current.now) previousEnd = current.now;
    return { startsAt, endsAt };
  });
}

/** `itemTimes` for the agenda as it goes on. */
export const agendaTimes = (agenda: AgendaDto) =>
  itemTimes(agenda.items, { id: agenda.currentItemId, now: agenda.now });

/**
 * A moment on the day of each item. An item without a time belongs to the day of the one before it,
 * or else to the first day. Null while no item has a time.
 */
function itemDays(items: readonly AgendaItemDto[]): (string | null)[] {
  let day = items.find((item) => item.startsAt)?.startsAt ?? null;
  return items.map((item) => {
    day = item.startsAt ?? day;
    return day;
  });
}

/** The days of the assembly, and the items of the one to show. */
export function agendaDays(agenda: AgendaDto, timeZone: string, chosenItemId: string | null) {
  const dates = itemDays(agenda.items);
  const dayOf = (index: number) => {
    const date = dates[index];
    return date ? formatDate(date, timeZone) : null;
  };
  const rows = agenda.items.map((item, index) => ({ item, index, day: dayOf(index) }));
  const dayOfItem = (id: string | null) => rows.find((row) => row.item.id === id)?.day;
  const today = formatDate(agenda.now, timeZone);
  const shown =
    dayOfItem(chosenItemId) ??
    dayOfItem(agenda.currentItemId) ??
    (rows.find((row) => row.day === today) ?? rows.find((row) => !row.item.isDone) ?? rows[0])
      ?.day ??
    null;
  const firstOfDays = rows.filter(
    (row, place) => rows.findIndex((other) => other.day === row.day) === place,
  );
  return {
    shown,
    days: firstOfDays
      .map(({ item, day, index }) => ({ day, date: dates[index] ?? '', firstItemId: item.id }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    rows: rows.filter((row) => row.day === shown),
  };
}

/** The current item, the one after it, and their times as text. */
export function currentAndNext(agenda: AgendaDto, timeZone: string) {
  const times = agendaTimes(agenda);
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
