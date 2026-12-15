import crypto from 'node:crypto';
import type { Logger } from 'pino';
import type { PrismaClient, StatisticEntityType } from '../../generated/prisma/client.js';

export interface StatUserInfo {
  id: string;
  country: string;
  section: string;
}

export function computeUserHash(userId: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(userId.trim().toLowerCase()).digest('hex');
}

export function computeHourBucket(date: Date = new Date()): string {
  return date.toISOString().slice(0, 13);
}

export function computeStatsExpiresAt(date: Date = new Date()): Date {
  const expires = new Date(date.getTime());
  expires.setUTCFullYear(expires.getUTCFullYear() + 3);
  expires.setUTCMonth(expires.getUTCMonth() + 1);
  return expires;
}

export class StatisticsRecorder {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly hmacSecret: string,
    private readonly logger: Logger,
  ) {}

  async recordRead(
    entityType: StatisticEntityType,
    entityId: string | null | undefined,
    user: StatUserInfo,
    now: Date = new Date(),
  ): Promise<void> {
    try {
      const userHash = computeUserHash(user.id, this.hmacSecret);
      const hourBucket = computeHourBucket(now);
      const expiresAt = computeStatsExpiresAt(now);

      await this.prisma.statisticEntry.createMany({
        data: [
          {
            entityType,
            entityId: entityId ?? '',
            hourBucket,
            userHash,
            country: user.country,
            section: user.section,
            expiresAt,
          },
        ],
        skipDuplicates: true,
      });
    } catch (err) {
      this.logger.warn(
        { err, entityType, entityId },
        'Failed recording engagement statistic (non-fatal)',
      );
    }
  }
}
