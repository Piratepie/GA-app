import type { StatisticEntityType } from '@ga-app/shared';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';

export interface StatisticsFilter {
  entityType: StatisticEntityType;
  entityId?: string;
  /** First and last hour, as `2026-12-31T23`. */
  firstHour: string;
  lastHour: string;
  /** Length of the part of an hour that names its interval: 13 (hour), 10 (day), 7 (month) or 0 (everything). */
  intervalLength: number;
}

export interface SeriesRow {
  interval: string;
  name: string;
  users: number;
}

const matches = ({ entityType, entityId, firstHour, lastHour }: StatisticsFilter) => Prisma.sql`
  entity_type = ${entityType}::statistic_entity_type
  AND hour_bucket BETWEEN ${firstHour} AND ${lastHour}
  ${entityId === undefined ? Prisma.empty : Prisma.sql`AND entity_id = ${entityId}`}`;

export class StatisticsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async totals(filter: StatisticsFilter) {
    const [row] = await this.prisma.$queryRaw<
      Array<{ users: number; countries: number; sections: number }>
    >`
      SELECT count(DISTINCT user_hash)::int AS users,
             count(DISTINCT NULLIF(country, ''))::int AS countries,
             count(DISTINCT NULLIF(section, ''))::int AS sections
      FROM statistic_entries WHERE ${matches(filter)}`;
    return row ?? { users: 0, countries: 0, sections: 0 };
  }

  series(filter: StatisticsFilter, groupBy: 'country' | 'section'): Promise<SeriesRow[]> {
    const column = Prisma.raw(groupBy);
    return this.prisma.$queryRaw<SeriesRow[]>`
      SELECT interval, name, count(DISTINCT user_hash)::int AS users
      FROM (
        SELECT left(hour_bucket, ${filter.intervalLength}::int) AS interval,
               ${column} AS name, user_hash
        FROM statistic_entries WHERE ${matches(filter)}
      ) AS reads
      GROUP BY interval, name ORDER BY name, interval`;
  }

  /** Sessions, drafts, statistics, and notifications from before `notificationsBefore`. */
  async deleteExpired(now: Date, notificationsBefore: Date) {
    const expired = { where: { expiresAt: { lt: now } } };
    const [sessions, drafts, statistics, notifications] = await Promise.all([
      this.prisma.session.deleteMany(expired),
      this.prisma.userDraft.deleteMany(expired),
      this.prisma.statisticEntry.deleteMany(expired),
      this.prisma.notification.deleteMany({ where: { createdAt: { lt: notificationsBefore } } }),
    ]);
    return {
      sessions: sessions.count,
      drafts: drafts.count,
      statistics: statistics.count,
      notifications: notifications.count,
    };
  }

  async smallestGroup(): Promise<number> {
    const config = await this.prisma.appConfiguration.findUniqueOrThrow({
      where: { id: 1 },
      select: { statisticsSmallestGroup: true },
    });
    return config.statisticsSmallestGroup;
  }

  /** Private files that belong to nothing, for example because an application was withdrawn. */
  findUnusedPrivateFiles(uploadedBefore: Date) {
    return this.prisma.mediaFile.findMany({
      where: {
        kind: 'PRIVATE_ATTACHMENT',
        createdAt: { lt: uploadedBefore },
        applicationAttachments: { none: {} },
        delegations: { none: {} },
      },
      select: { id: true, storageKey: true },
    });
  }

  async deleteFile(id: string): Promise<void> {
    await this.prisma.mediaFile.delete({ where: { id } });
  }
}
