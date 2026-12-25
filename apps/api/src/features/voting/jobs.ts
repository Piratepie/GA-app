import { Prisma } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import { OPEN_PLANNED_VOTES_JOB, openPlannedVotes } from './planned-opening.js';

/**
 * Runs every minute. PostgreSQL stamps each row with the transaction that wrote it. A vote marks its
 * seat and adds to the totals in one transaction, so those stamps show who chose what to somebody
 * with access to the database. Once a secret vote has ended, this writes the totals again in one
 * transaction for all votes together, in a new file without the older copies of those rows.
 */
export async function eraseVoteTrails(deps: AppDeps, now = new Date()): Promise<void> {
  const { prisma, logger } = deps;
  let sessionIds: string[];
  try {
    sessionIds = await prisma.$transaction((tx) => rewriteTotals(tx, now));
  } catch (err) {
    logger.warn({ err }, 'Could not erase the trail of a secret vote yet; trying again');
    return;
  }
  if (sessionIds.length === 0) return;

  await dropWriteAheadLog(deps);
  await prisma.$executeRaw`
    UPDATE voting_sessions SET trail_erased_at = ${now} WHERE id IN (${Prisma.join(sessionIds)})`;
}

/** Returns the secret votes that have ended since the last time. */
async function rewriteTotals(tx: Prisma.TransactionClient, now: Date): Promise<string[]> {
  // Short, because new votes wait behind this lock. A backup can hold it up; then the next run does it.
  await tx.$executeRaw`SET LOCAL lock_timeout = '2s'`;
  // The lock waits for votes that are being cast at this moment.
  const ended = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM voting_sessions
    WHERE type = 'FORM_SECRET' AND ends_at <= ${now} AND trail_erased_at IS NULL
    ORDER BY id
    FOR UPDATE`;
  if (ended.length > 0) {
    await tx.$executeRaw`LOCK TABLE voting_results IN ACCESS EXCLUSIVE MODE`;
    const totals = await tx.votingResult.findMany();
    // Not VACUUM: that keeps old rows as long as any other transaction might still ask for them.
    await tx.$executeRaw`TRUNCATE voting_results`;
    await tx.votingResult.createMany({ data: totals });
  }
  return ended.map(({ id }) => id);
}

/**
 * PostgreSQL also writes every change to a log on disk, to recover from a crash. This starts a new
 * file and lets go of the old ones. It needs rights that the database user has in `deploy/`, but
 * may not have elsewhere.
 */
async function dropWriteAheadLog({ prisma, logger }: AppDeps): Promise<void> {
  try {
    await prisma.$executeRaw`SELECT pg_switch_wal()`;
    await prisma.$executeRaw`CHECKPOINT`;
  } catch (err) {
    logger.warn({ err }, 'The database user may not clear the write-ahead log after a secret vote');
  }
}

export async function registerVotingJobs(deps: AppDeps): Promise<void> {
  await deps.jobs.schedule('voting-erase-trails', '* * * * *', () => eraseVoteTrails(deps));
  await deps.jobs.schedule(OPEN_PLANNED_VOTES_JOB, '* * * * *', () => openPlannedVotes(deps));
}
