import type {
  CleanupResultDto,
  StatisticGranularity,
  StatisticsDto,
  StatisticsQuery,
} from '@ga-app/shared';
import { badRequest } from '../../core/errors.js';
import { PersonalDataKeeper } from '../../core/personal-data.js';
import { computeHourBucket } from '../../core/statistics/recorder.js';
import type { AppDeps } from '../../types.js';
import { mergeSmallGroups } from './privacy.js';
import type { SeriesRow, StatisticsRepository } from './repository.js';

const MAX_TIME_POINTS = 1_500;
const NOTIFICATION_DAYS = 90;
const UNUSED_FILE_DAYS = 7;
const DAY_MS = 24 * 60 * 60_000;

/** `2026-12-31T23` names an hour, its first 10 characters the day and its first 7 the month. */
export const INTERVAL_LENGTH: Record<StatisticGranularity, number> = {
  HOURLY: 13,
  DAILY: 10,
  MONTHLY: 7,
};
export const INTERVAL_START_SUFFIX: Record<StatisticGranularity, string> = {
  HOURLY: ':00:00.000Z',
  DAILY: 'T00:00:00.000Z',
  MONTHLY: '-01T00:00:00.000Z',
};

/** Every interval from `since` up to and including the one that contains `to`. */
export function listIntervals(since: Date, to: Date, granularity: StatisticGranularity): string[] {
  const length = INTERVAL_LENGTH[granularity];
  const last = computeHourBucket(to).slice(0, length);
  const intervals: string[] = [];
  const cursor = new Date(
    computeHourBucket(since).slice(0, length) + INTERVAL_START_SUFFIX[granularity],
  );
  for (;;) {
    const interval = computeHourBucket(cursor).slice(0, length);
    if (interval > last) return intervals;
    if (intervals.length === MAX_TIME_POINTS) {
      throw badRequest('PERIOD_TOO_LONG', 'Choose a shorter period or larger intervals');
    }
    intervals.push(interval);
    if (granularity === 'HOURLY') cursor.setUTCHours(cursor.getUTCHours() + 1);
    else if (granularity === 'DAILY') cursor.setUTCDate(cursor.getUTCDate() + 1);
    else cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
}

export function toSeries(
  rows: readonly SeriesRow[],
  intervals: readonly string[],
  minimum: number,
) {
  const position = new Map(intervals.map((interval, index) => [interval, index]));
  const series = new Map<string, number[]>();
  for (const { name, interval, users } of rows) {
    const index = position.get(interval);
    if (index === undefined) continue;
    const values = series.get(name) ?? intervals.map(() => 0);
    values[index] = (values[index] ?? 0) + users;
    series.set(name, values);
  }
  if (minimum > 1) {
    for (const [name, values] of series) {
      let hasVisible = false;
      for (let i = 0; i < values.length; i += 1) {
        const count = values[i] ?? 0;
        if (count < minimum) {
          values[i] = 0;
        } else {
          hasVisible = true;
        }
      }
      if (!hasVisible) series.delete(name);
    }
  }
  return Object.fromEntries(series);
}

export class StatisticsService {
  constructor(
    private readonly repo: StatisticsRepository,
    private readonly deps: AppDeps,
  ) {}

  async query(query: StatisticsQuery): Promise<StatisticsDto> {
    const { entityType, entityId, granularity } = query;
    const since = new Date(query.since);
    const to = new Date(query.to);
    const intervals = listIntervals(since, to, granularity);
    const filter = {
      entityType,
      ...(entityId ? { entityId } : {}),
      firstHour: computeHourBucket(since),
      lastHour: computeHourBucket(to),
      intervalLength: INTERVAL_LENGTH[granularity],
    };
    const wholePeriod = { ...filter, intervalLength: 0 };
    const [totals, countries, sections, perCountry, perSection, smallestGroup] = await Promise.all([
      this.repo.totals(filter),
      this.repo.series(filter, 'country'),
      this.repo.series(filter, 'section'),
      this.repo.series(wholePeriod, 'country'),
      this.repo.series(wholePeriod, 'section'),
      this.repo.smallestGroup(),
    ]);
    const byCountry = mergeSmallGroups(perCountry, countries, smallestGroup);
    const bySection = mergeSmallGroups(perSection, sections, smallestGroup);
    return {
      timePoints: intervals.map((interval) => interval + INTERVAL_START_SUFFIX[granularity]),
      totals,
      byCountry: toSeries(byCountry.series, intervals, smallestGroup),
      bySection: toSeries(bySection.series, intervals, smallestGroup),
      usersByCountry: byCountry.totals,
      usersBySection: bySection.totals,
      smallestGroup,
    };
  }

  /** Removes everything that is past its retention period. */
  async cleanUp(now = new Date()): Promise<CleanupResultDto> {
    const deleted = await this.repo.deleteExpired(
      now,
      new Date(now.getTime() - NOTIFICATION_DAYS * DAY_MS),
    );
    const personalData = await new PersonalDataKeeper(this.deps).run(now);
    await this.deps.activity.removeOldPersonalData(now);
    const files = await this.repo.findUnusedPrivateFiles(
      new Date(now.getTime() - UNUSED_FILE_DAYS * DAY_MS),
    );
    let privateFiles = 0;
    for (const { id, storageKey } of files) {
      try {
        await this.deps.storage.delete(storageKey);
        await this.repo.deleteFile(id);
        privateFiles += 1;
      } catch (err) {
        this.deps.logger.warn(
          { err, id },
          'Could not delete an unused file; trying again tomorrow',
        );
      }
    }
    const result = { ...deleted, ...personalData, privateFiles };
    this.deps.logger.info(result, 'Retention clean-up finished');
    return result;
  }
}
