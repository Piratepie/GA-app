import { FORMER_MEMBER_ID, fullName } from '../../core/db/users.js';
import { queueEmails, webUrl } from '../../core/mail/notifications.js';
import { isNearEvent } from '../../core/personal-data.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import { UsersRepository } from './repository.js';

const DAY_MS = 24 * 60 * 60_000;
const NOTICE_DAYS = 30;

/**
 * Accounts that may go. Never an administrator, never somebody who is banned, because a new
 * account would undo that, and never somebody with a seat in a vote that is not over.
 */
const unusedSince = (cutoff: Date, now: Date): Prisma.UserWhereInput => ({
  id: { not: FORMER_MEMBER_ID },
  isAdmin: false,
  isBanned: false,
  // Without a login, the account counts from when somebody else added it
  OR: [{ lastLoginAt: { lt: cutoff } }, { lastLoginAt: null, createdAt: { lt: cutoff } }],
  // A login that is used stays valid, so somebody can be active without signing in again
  sessions: { none: { expiresAt: { gt: now } } },
  heldTickets: {
    none: {
      session: {
        archivedAt: null,
        OR: [{ endsAt: null, updatedAt: { gt: cutoff } }, { endsAt: { gt: now } }],
      },
    },
  },
});

/** Runs every night. Tells people first, and removes their account 30 days later. */
export async function removeUnusedAccounts(deps: AppDeps, now = new Date()): Promise<number> {
  const { prisma } = deps;
  const config = await prisma.appConfiguration.findUnique({
    where: { id: 1 },
    select: { unusedAccountMonths: true, appTitle: true, timezone: true },
  });
  if (!config || (await isNearEvent(prisma, now))) return 0;
  if (config.unusedAccountMonths === null) {
    await forgetNotices(deps, {});
    return 0;
  }
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - config.unusedAccountMonths);
  const almost = unusedSince(new Date(cutoff.getTime() + NOTICE_DAYS * DAY_MS), now);
  // Whoever came back, or got a longer period, is told again the next time
  await forgetNotices(deps, { NOT: almost });

  const removable: Prisma.UserWhereInput = {
    ...unusedSince(cutoff, now),
    removalNoticeSentAt: { lte: new Date(now.getTime() - NOTICE_DAYS * DAY_MS) },
  };
  const accounts = await prisma.user.findMany({ where: removable, select: { id: true } });
  const repo = new UsersRepository(prisma, deps.storage);
  let removed = 0;
  for (const { id } of accounts) {
    if ((await repo.removeMember(id, removable)) === 'removed') removed += 1;
  }
  if (removed > 0) {
    await deps.activity.record({
      action: 'access.unusedAccountsRemoved',
      actorKind: 'SYSTEM',
      details: { count: removed },
    });
  }

  await tellOwners(deps, { ...almost, removalNoticeSentAt: null }, config, now);
  return removed;
}

function forgetNotices(deps: AppDeps, where: Prisma.UserWhereInput) {
  return deps.prisma.user.updateMany({
    where: { AND: [where, { removalNoticeSentAt: { not: null } }] },
    data: { removalNoticeSentAt: null },
  });
}

async function tellOwners(
  deps: AppDeps,
  where: Prisma.UserWhereInput,
  config: { appTitle: string; timezone: string },
  now: Date,
): Promise<void> {
  const owners = await deps.prisma.user.findMany({
    where,
    select: { id: true, email: true, firstName: true, lastName: true, preferredLocale: true },
  });
  if (owners.length === 0) return;
  const detail = new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'long',
    timeZone: config.timezone,
  }).format(new Date(now.getTime() + NOTICE_DAYS * DAY_MS));
  await queueEmails(
    deps,
    owners
      .filter(({ email }) => email !== '')
      .map((owner) => ({
        to: owner.email,
        templateKey: 'notify-account-removal' as const,
        ...(owner.preferredLocale ? { locale: owner.preferredLocale } : {}),
        variables: {
          user: fullName(owner),
          title: config.appTitle,
          detail,
          url: webUrl(deps, '/auth'),
        },
      })),
  );
  await deps.prisma.user.updateMany({
    where: { id: { in: owners.map(({ id }) => id) } },
    data: { removalNoticeSentAt: now },
  });
}

export async function registerUserJobs(deps: AppDeps): Promise<void> {
  await deps.jobs.schedule('users-unused-accounts', '15 4 * * *', async () => {
    await removeUnusedAccounts(deps);
  });
}
