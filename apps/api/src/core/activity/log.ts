import type { ActivityAction, ActivityActorKind, ActivityDetails } from '@ga-app/shared';
import type { Logger } from 'pino';
import type { ActivityLogEntry, Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { CHAIN_START, fitsAfter, hashOfEntry, hashOfPersonalPart, newSalt } from './chain.js';

export interface NewActivity {
  action: ActivityAction;
  actorKind: ActivityActorKind;
  actorId?: string;
  targetId?: string | null;
  details?: ActivityDetails;
}

export interface ChainCheck {
  isIntact: boolean;
  entries: number;
  brokenAt: number | null;
  fingerprint: string | null;
}

type Db = PrismaClient | Prisma.TransactionClient;

/** Any number, as long as nothing else in this database uses it for an advisory lock. */
const LOCK_ID = 7_242_001;
const CHECK_BATCH = 1_000;

/**
 * The only place that writes to the activity log. Entries form a chain, so they are written one
 * after the other: in a queue here, and behind a lock in the database in case two copies of the
 * app overlap during an update.
 */
export class ActivityLog {
  private queue: Promise<void> = Promise.resolve();
  private missed = 0;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly logger: Logger,
  ) {}

  /**
   * Resolves when the entry is stored. The action itself has already happened, so a failure cannot
   * undo it; instead the next entry says that something is missing.
   */
  record(activity: NewActivity): Promise<void> {
    this.queue = this.queue.then(async () => {
      try {
        if (this.missed > 0) {
          await this.append({
            action: 'log.missed',
            actorKind: 'SYSTEM',
            details: { count: this.missed },
          });
          this.missed = 0;
        }
        await this.append(activity);
      } catch (err) {
        this.missed += 1;
        this.logger.error({ err, action: activity.action }, 'Could not write to the activity log');
      }
    });
    return this.queue;
  }

  private async append(activity: NewActivity): Promise<void> {
    const actorId = activity.actorId ?? null;
    const details = JSON.stringify(activity.details ?? {});
    const actorSalt = newSalt();
    const detailsSalt = newSalt();
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_ID})`;
      const last = await tx.activityLogEntry.findFirst({
        orderBy: { seq: 'desc' },
        select: { seq: true, hash: true },
      });
      const entry = {
        seq: (last?.seq ?? 0) + 1,
        at: new Date(),
        action: activity.action,
        actorKind: activity.actorKind,
        actorHash: hashOfPersonalPart(actorSalt, actorId),
        targetId: activity.targetId ?? null,
        detailsHash: hashOfPersonalPart(detailsSalt, details),
        previousHash: last?.hash ?? CHAIN_START,
      };
      await tx.activityLogEntry.create({
        data: { ...entry, hash: hashOfEntry(entry), actorId, actorSalt, details, detailsSalt },
      });
    });
  }

  /** Reads the whole log and works out every hash again. */
  async check(): Promise<ChainCheck> {
    let previous: ActivityLogEntry | null = null;
    let entries = 0;
    for (;;) {
      const batch: ActivityLogEntry[] = await this.prisma.activityLogEntry.findMany({
        where: { seq: { gt: previous?.seq ?? 0 } },
        orderBy: { seq: 'asc' },
        take: CHECK_BATCH,
      });
      for (const entry of batch) {
        if (!fitsAfter(previous, entry)) {
          return {
            isIntact: false,
            entries: await this.prisma.activityLogEntry.count(),
            brokenAt: (previous?.seq ?? 0) + 1,
            fingerprint: null,
          };
        }
        previous = entry;
        entries += 1;
      }
      if (batch.length < CHECK_BATCH) break;
    }
    return { isIntact: true, entries, brokenAt: null, fingerprint: previous?.hash ?? null };
  }

  /** Whether this person did this to this thing after `since`. */
  async hasEntrySince(activity: NewActivity, since: Date): Promise<boolean> {
    const { action, actorId, targetId } = activity;
    const found = await this.prisma.activityLogEntry.findFirst({
      where: { action, actorId: actorId ?? null, targetId: targetId ?? null, at: { gt: since } },
      select: { seq: true },
    });
    return found !== null;
  }

  /** Takes names and details out of entries older than the period in the settings. */
  async removeOldPersonalData(now: Date): Promise<number> {
    const config = await this.prisma.appConfiguration.findUnique({
      where: { id: 1 },
      select: { activityLogMonths: true },
    });
    if (!config) return 0;
    const cutoff = new Date(now);
    cutoff.setUTCMonth(cutoff.getUTCMonth() - config.activityLogMonths);
    const { count } = await this.prisma.activityLogEntry.updateMany({
      where: {
        at: { lt: cutoff },
        OR: [{ actorSalt: { not: null } }, { detailsSalt: { not: null } }],
      },
      data: { actorId: null, actorSalt: null, details: null, detailsSalt: null },
    });
    if (count > 0) {
      await this.record({
        action: 'log.personalDataRemoved',
        actorKind: 'SYSTEM',
        details: { count },
      });
    }
    return count;
  }
}

/**
 * For a member whose data is removed: takes out what they did as an ordinary member, and the
 * details of what was done to them. What somebody did with extra rights keeps its name until the
 * period in the settings is over, so that nobody can clear their tracks this way.
 */
export async function removeMemberFromActivityLog(db: Db, userId: string): Promise<void> {
  await db.activityLogEntry.updateMany({
    where: { actorId: userId, actorKind: 'MEMBER' },
    data: { actorId: null, actorSalt: null },
  });
  await db.$executeRaw`
    UPDATE activity_log SET details = NULL, details_salt = NULL
    WHERE strpos(details, ${JSON.stringify(userId)}) > 0`;
}
