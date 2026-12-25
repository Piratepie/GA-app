import { type CalendarItemDto, dayIn, daysBefore } from '@ga-app/shared';

/** A calendar day is a string like 2027-03-15, a month a string like 2027-03. */
export const addDays = (day: string, days: number): string => daysBefore(day, -days);

export const monthOf = (day: string): string => day.slice(0, 7);

export function addMonths(month: string, months: number): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 7);
}

/** The weeks of a month, from Monday to Sunday, with the days around it that fill them. */
export function weeksOf(month: string): string[][] {
  const first = `${month}-01`;
  const daysSinceMonday = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const weeks: string[][] = [];
  let monday = addDays(first, -daysSinceMonday);
  while (monday < `${addMonths(month, 1)}-01`) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(monday, index)));
    monday = addDays(monday, 7);
  }
  return weeks;
}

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

const format = (options: Intl.DateTimeFormatOptions) => (day: string) =>
  new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`),
  );

export const formatDay = format({ weekday: 'long', day: 'numeric', month: 'long' });
export const formatMonth = (month: string) =>
  format({ month: 'long', year: 'numeric' })(`${month}-01`);
export const formatWeekday = format({ weekday: 'short' });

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
  return format({ month: 'short', ...(isClear ? {} : { year: 'numeric' }) })(day);
}
