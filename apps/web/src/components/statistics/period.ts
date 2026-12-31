import type { StatisticGranularity } from '@ga-app/shared';

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;
/** More days than this are easier to read per month. */
const MAX_DAILY_DAYS = 92;

export const RECENT = {
  day: { length: DAY_MS - HOUR_MS, granularity: 'HOURLY' },
  week: { length: 6 * DAY_MS, granularity: 'DAILY' },
  month: { length: 29 * DAY_MS, granularity: 'DAILY' },
  year: { length: 334 * DAY_MS, granularity: 'MONTHLY' },
} as const satisfies Record<string, { length: number; granularity: StatisticGranularity }>;

export interface Range {
  since: string;
  to: string;
  granularity: StatisticGranularity;
}

export type RecentPeriod = keyof typeof RECENT;
export const RECENT_PERIODS: readonly RecentPeriod[] = ['day', 'week', 'month', 'year'];
type Period = RecentPeriod | 'custom';
export const PERIODS: readonly Period[] = [...RECENT_PERIODS, 'custom'];

export function recentRange(period: RecentPeriod, now: number): Range {
  const { length, granularity } = RECENT[period];
  return {
    since: new Date(now - length).toISOString(),
    to: new Date(now).toISOString(),
    granularity,
  };
}

/** The time to ask for, or `null` while the chosen dates are not complete. */
export function toRange(
  { period, from, until }: { period: Period; from: string; until: string },
  now: number,
): Range | null {
  if (period !== 'custom') return recentRange(period, now);
  const isDay = (value: string) =>
    /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(value));
  if (!isDay(from) || !isDay(until) || until < from) return null;
  // Hours are shown in local time, so one day is a local day. Days are counted in UTC.
  if (from === until) {
    return {
      since: new Date(`${from}T00:00:00`).toISOString(),
      to: new Date(`${until}T23:59:59`).toISOString(),
      granularity: 'HOURLY',
    };
  }
  const days = (Date.parse(until) - Date.parse(from)) / DAY_MS + 1;
  return {
    since: `${from}T00:00:00.000Z`,
    to: `${until}T23:59:59.999Z`,
    granularity: days > MAX_DAILY_DAYS ? 'MONTHLY' : 'DAILY',
  };
}
