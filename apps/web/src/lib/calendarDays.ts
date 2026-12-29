import { daysBefore } from '@ga-app/shared';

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

export const formatDayAs = (options: Intl.DateTimeFormatOptions) => (day: string) =>
  new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`),
  );

export const formatDay = formatDayAs({ weekday: 'long', day: 'numeric', month: 'long' });
export const formatMonth = (month: string) =>
  formatDayAs({ month: 'long', year: 'numeric' })(`${month}-01`);
export const formatWeekday = formatDayAs({ weekday: 'short' });
