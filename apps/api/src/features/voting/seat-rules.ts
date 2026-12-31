import { RoleMappingSchema } from '@ga-app/shared';
import { fullName } from '../../core/db/users.js';
import { mayRepresent } from '../../core/delegations.js';
import { badRequest, conflict } from '../../core/errors.js';
import { withPermissions } from '../../core/permissions/index.js';
import type { User } from '../../generated/prisma/client.js';
import type { TicketRow, Tx } from './repository.js';

const nameOf = (user: User): string => fullName(user) || user.id;

export const holdersOf = (tickets: readonly TicketRow[]): string[] =>
  tickets.flatMap((ticket) => ticket.holderUserId ?? []);

/**
 * Checks only who gets a seat now. A mistake in another seat must not stop the chair from giving
 * this one to the right person during the assembly.
 */
export async function assertMayHoldSeats(
  tx: Tx,
  isAssembly: boolean,
  added: readonly string[],
): Promise<void> {
  if (added.length === 0) return;
  const people = await tx.user.findMany({ where: { id: { in: [...new Set(added)] } } });
  await assertNoVoterChecks(tx, people);
  if (isAssembly) await assertMayVoteAtAssembly(tx, people);
}

/** Who checks a vote does not vote in it. */
async function assertNoVoterChecks(tx: Tx, people: readonly User[]): Promise<void> {
  const both: User[] = [];
  for (const person of people) {
    const { isAdmin, permissions } = await withPermissions(tx, person);
    if (!isAdmin && permissions.has('voting.view')) both.push(person);
  }
  if (both.length === 0) return;
  throw conflict(
    'SCRUTINEER_IS_VOTER',
    `${both.map(nameOf).join(', ')}: who checks votes cannot have a seat`,
  );
}

/** The same people as in a registration, for seats given by hand. */
async function assertMayVoteAtAssembly(tx: Tx, people: readonly User[]): Promise<void> {
  const config = await tx.appConfiguration.findUnique({
    where: { id: 1 },
    select: { roleMapping: true },
  });
  const roleMapping = RoleMappingSchema.safeParse(config?.roleMapping).data;

  const excluded = people.filter((person) => !mayRepresent(person.roles, roleMapping));
  if (excluded.length > 0) {
    throw badRequest(
      'MAY_NOT_REPRESENT',
      `${excluded.map(nameOf).join(', ')}: members of the International Board, the Arbitration Board, the Audit Commission and the GA CT cannot have a seat in a vote of the assembly`,
    );
  }
}
