import { type CalendarItemDto, dayIn } from '@ga-app/shared';
import { addDays, formatDayAs } from '@/lib/calendarDays';

/** What to ask the API for, with room for the difference between time zones. */
export const periodOf = (firstDay: string, lastDay: string) => ({
  from: `${addDays(firstDay, -1)}T00:00:00Z`,
  to: `${addDays(lastDay, 2)}T00:00:00Z`,
});

type Dates = Pick<CalendarItemDto, 'startsAt' | 'endsAt' | 'isAllDay'>;

/** The first and last day of an item, in the time zone of the app. */
export function daysOf({ startsAt, endsAt, isAllDay }: Dates, timeZone: string) {
  if (isAllDay) return { first: startsAt.slice(0, 10), last: (endsAt ?? startsAt).slice(0, 10) };
  const first = dayIn(timeZone, new Date(startsAt));
  if (!endsAt || endsAt <= startsAt) return { first, last: first };
  // Something that ends at midnight does not touch the next day
  return { first, last: dayIn(timeZone, new Date(Date.parse(endsAt) - 1)) };
}

export function itemsOn<T extends Dates>(items: readonly T[], day: string, timeZone: string): T[] {
  return items.filter((item) => {
    const { first, last } = daysOf(item, timeZone);
    return first <= day && day <= last;
  });
}

/** When an item is, in one line. */
export function formatWhen({ startsAt, endsAt, isAllDay }: Dates, timeZone: string): string {
  const formatter = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(isAllDay ? { timeZone: 'UTC' } : { hour: '2-digit', minute: '2-digit', timeZone }),
  });
  const start = new Date(startsAt);
  return endsAt && endsAt > startsAt
    ? formatter.formatRange(start, new Date(endsAt))
    : formatter.format(start);
}

/** Next to the number of the day: the weekday and time, or from when to when. */
export function formatHours(item: Dates, timeZone: string): string {
  const { first, last } = daysOf(item, timeZone);
  const formatter = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    ...(first === last ? {} : { day: 'numeric', month: 'short' }),
    ...(item.isAllDay ? { timeZone: 'UTC' } : { hour: 'numeric', minute: '2-digit', timeZone }),
  });
  const start = new Date(item.startsAt);
  return item.endsAt && item.endsAt > item.startsAt
    ? formatter.formatRange(start, new Date(item.endsAt))
    : formatter.format(start);
}

/** The month below the number of a day. With the year, unless it is soon or this year. */
export function formatShortMonth(day: string, today: string): string {
  const isClear =
    day.slice(0, 4) === today.slice(0, 4) || (day > today && day < addDays(today, 300));
  return formatDayAs({ month: 'short', ...(isClear ? {} : { year: 'numeric' }) })(day);
}

export interface Segment<T> {
  item: T;
  /** Over how many days of this week the bar goes. 0 on the days after the first one. */
  length: number;
  /** False where the item goes on from the day before, or on to the next one. */
  startsHere: boolean;
  endsHere: boolean;
}

/**
 * What stands on each day of a week, from top to bottom. An item of a few days has the same place on
 * all of them, so that it reads as one bar; `null` keeps a place free.
 */
export function placesOf<T extends Dates>(
  week: readonly string[],
  items: readonly T[],
  timeZone: string,
): (Segment<T> | null)[][] {
  const places: (Segment<T> | null)[][] = week.map(() => []);
  const spans = items
    .map((item) => ({ item, ...daysOf(item, timeZone) }))
    .filter(({ first, last }) => first <= (week.at(-1) ?? '') && last >= (week[0] ?? ''))
    // What takes several days goes on top, and then what comes first
    .sort(
      (a, b) =>
        Number(b.last > b.first) - Number(a.last > a.first) ||
        a.item.startsAt.localeCompare(b.item.startsAt),
    );
  for (const { item, first, last } of spans) {
    const days = week.flatMap((day, index) => (first <= day && day <= last ? [index] : []));
    let place = 0;
    while (days.some((index) => places[index]?.[place])) place += 1;
    for (const index of days) {
      const column = places[index];
      if (!column) continue;
      while (column.length < place) column.push(null);
      column[place] = {
        item,
        length: index === days[0] ? days.length : 0,
        startsHere: week[index] === first,
        endsHere: week[days.at(-1) ?? index] === last,
      };
    }
  }
  return places;
}
