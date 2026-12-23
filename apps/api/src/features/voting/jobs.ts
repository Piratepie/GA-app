import pg from 'pg';
import { Prisma } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';

/** Short, because new votes wait behind this lock. A backup can hold it up; then the next run does it. */
const LOCK_TIMEOUT_MS = 2_000;

/**
 * Runs every minute. PostgreSQL stamps each row with the transaction that wrote it. A vote marks its
 * seat and adds to the totals in one transaction, so those stamps show who chose what to somebody
 * with access to the database. Once a secret vote has ended, this writes its totals again in one
 * transaction for all votes together, and removes the older copies of those rows.
 */
export async function eraseVoteTrails(deps: AppDeps, now = new Date()): Promise<void> {
  const { prisma, logger } = deps;
  const sessionIds = await prisma.$transaction(async (tx) => {
    // The lock waits for votes that are being cast at this moment.
    const ended = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM voting_sessions
      WHERE type = 'FORM_SECRET' AND ends_at <= ${now} AND trail_erased_at IS NULL
      ORDER BY id
      FOR UPDATE`;
    const ids = ended.map(({ id }) => id);
    if (ids.length > 0) {
      await tx.$executeRaw`
        UPDATE voting_results SET total_weight = total_weight
        WHERE session_id IN (${Prisma.join(ids)})`;
    }
    return ids;
  });
  if (sessionIds.length === 0) return;

  // A connection of its own, because the time limit must not reach other queries.
  const client = new pg.Client({
    connectionString: deps.env.DATABASE_URL,
    lock_timeout: LOCK_TIMEOUT_MS,
  });
  // Without a listener, a connection that is cut off would end the whole app
  client.on('error', (err) => logger.warn({ err }, 'Lost the connection that erases vote trails'));
  try {
    await client.connect();
    await client.query('VACUUM FULL voting_results');
    await dropWriteAheadLog(client, deps);
  } catch (err) {
    logger.warn({ err }, 'Could not erase the trail of a secret vote yet; trying again');
    return;
  } finally {
    await client.end();
  }
  await prisma.$executeRaw`
    UPDATE voting_sessions SET trail_erased_at = ${now} WHERE id IN (${Prisma.join(sessionIds)})`;
}

/**
 * PostgreSQL also writes every change to a log on disk, to recover from a crash. This starts a new
 * file and lets go of the old ones. It needs rights that the database user has in `deploy/`, but
 * may not have elsewhere.
 */
async function dropWriteAheadLog(client: pg.Client, { logger }: AppDeps): Promise<void> {
  try {
    await client.query('SELECT pg_switch_wal()');
    await client.query('CHECKPOINT');
  } catch (err) {
    logger.warn({ err }, 'The database user may not clear the write-ahead log after a secret vote');
  }
}

export async function registerVotingJobs(deps: AppDeps): Promise<void> {
  await deps.jobs.schedule('voting-erase-trails', '* * * * *', () => eraseVoteTrails(deps));
}
