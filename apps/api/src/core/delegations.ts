import { findVoter, type RoleMapping, resolveAppRoles, type UserRole } from '@ga-app/shared';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { fullName, USER_SUMMARY_SELECT } from './db/users.js';
import type { CurrentUser } from './permissions/index.js';

/** Statutes 19.1b and 38.4: they cannot be a delegate and cannot hold a proxy. */
const EXCLUDED_ROLES: readonly UserRole[] = [
  'INTERNATIONAL_BOARD',
  'INTERNATIONAL_AB',
  'INTERNATIONAL_AC',
  'INTERNATIONAL_GA_CT',
];

export function mayRepresent(roles: readonly string[], roleMapping?: RoleMapping): boolean {
  return !resolveAppRoles(roles, roleMapping).some((role) => EXCLUDED_ROLES.includes(role));
}

export interface RegisteredVoter {
  /** Null when nobody can cast the vote. */
  userId: string | null;
  name: string | null;
  proxyHolder: string | null;
}

/** Who casts the vote of each organisation with the right to vote, by code, as confirmed. */
export async function confirmedVoters(
  db: PrismaClient | Prisma.TransactionClient,
  eventId: string,
): Promise<Map<string, RegisteredVoter>> {
  const [organisations, delegations] = await Promise.all([
    db.nationalOrganisation.findMany({ where: { hasVotingRight: true } }),
    db.delegation.findMany({
      where: { eventId, status: 'CONFIRMED' },
      include: {
        votingDelegate: { select: USER_SUMMARY_SELECT },
        proxyPerson: { select: USER_SUMMARY_SELECT },
        proxyOrganisation: true,
      },
    }),
  ]);
  const people = new Map(
    delegations
      .flatMap((entry) => [entry.votingDelegate, entry.proxyPerson])
      .flatMap((user) => (user ? [[user.id, fullName(user) || user.id] as const] : [])),
  );
  return new Map(
    organisations.map((organisation) => {
      const own = delegations.find((entry) => entry.organisationId === organisation.id);
      const voter = own && findVoter(own, delegations);
      const userId = voter && 'userId' in voter ? voter.userId : null;
      const name = userId && (people.get(userId) ?? userId);
      const proxyHolder = own?.proxyOrganisation?.name ?? (own?.proxyUserId ? name : null);
      return [organisation.code, { userId, name, proxyHolder }];
    }),
  );
}

/** Whether somebody represents a National Organisation at the event, as confirmed (Statutes 34.1). */
export async function isConfirmedDelegate(
  db: PrismaClient,
  eventId: string,
  userId: string,
): Promise<boolean> {
  const found = await db.delegation.findFirst({
    where: { eventId, status: 'CONFIRMED', delegates: { some: { userId } } },
    select: { id: true },
  });
  return found !== null;
}

/** Confirmed delegates of the event, and whoever has the permission (Statutes 34.4). */
export async function mayAskProcedural(
  db: PrismaClient,
  eventId: string,
  actor: Pick<CurrentUser, 'id' | 'permissions' | 'isBanned'>,
): Promise<boolean> {
  if (actor.isBanned) return false;
  return (
    actor.permissions.has('agenda.propose') || (await isConfirmedDelegate(db, eventId, actor.id))
  );
}
