import { evaluateQuorum, type QuorumDto, QuorumSchema, type SeatBlock } from '@ga-app/shared';
import type { Prisma, VotingSession } from '../../generated/prisma/client.js';
import { blockOf, isFormSession } from './mappers.js';
import type { TicketRow, Tx, VotingRepository } from './repository.js';

/**
 * When each seat checked in, by its code. A vote uses the last roll call of the same event in
 * which somebody is present. Null when there is none, or when the vote has no event: another roll
 * call without an event can be of a meeting long ago. Then the app cannot know.
 */
async function findAttendance(repo: VotingRepository, session: VotingSession, tx?: Tx) {
  const rollCall =
    session.type === 'ROLL_CALL'
      ? session
      : session.eventId && (await repo.findCurrentRollCall(session.eventId, tx));
  if (!rollCall) return null;
  // While a vote opens, nobody can check in halfway
  if (tx) await repo.lockShared(tx, rollCall.id);
  const seats = await repo.listTickets({ sessionId: rollCall.id }, {}, tx);
  return {
    rollCall,
    checkedIn: new Map(seats.map((seat) => [seat.voterIdentifier, seat.presentAt])),
  };
}

/** Whether enough seats are present for this vote. Null when the app cannot know. */
export async function findQuorum(
  repo: VotingRepository,
  session: VotingSession,
  tx?: Tx,
): Promise<QuorumDto | null> {
  const attendance = await findAttendance(repo, session, tx);
  if (!attendance) return null;
  const { rollCall, checkedIn } = attendance;
  // The seats and weights of the vote itself count, because the list can have changed since.
  const seats = await seatsOf(repo, session, tx);
  return {
    rule: session.quorumRule,
    ...evaluateQuorum(
      session.quorumRule,
      seats.map((seat) => ({
        weight: seat.weight,
        isPresent: Boolean(checkedIn.get(seat.voterIdentifier)),
      })),
    ),
    seatsNotOnRollCall: seats.filter((seat) => !checkedIn.has(seat.voterIdentifier)).length,
    rollCallName: rollCall.name,
    rollCallId: rollCall.id,
  };
}

/** The quorum as it was when the vote started, kept with the results. */
export function storedQuorum(value: Prisma.JsonValue | null): QuorumDto | null {
  return value === null ? null : QuorumSchema.parse(value);
}

/** Whether a roll call decided who can vote when this vote opened. Otherwise everybody can. */
export const isByRollCall = (session: VotingSession): boolean =>
  isFormSession(session) && Boolean(storedQuorum(session.appliedQuorum)?.rollCallId);

/** Why nobody can vote with this seat in an open vote. Null when somebody can, or did. */
export const blockIn = (
  session: VotingSession,
  ticket: Parameters<typeof blockOf>[0],
): SeatBlock | null => blockOf(ticket, isByRollCall(session));

/**
 * The seats, and whether only those that are present can vote. Before a vote opens that is as the
 * roll call is now; from then on the vote keeps its own copy.
 */
export async function votersOf(
  repo: VotingRepository,
  session: VotingSession,
): Promise<{ seats: TicketRow[]; isByRollCall: boolean }> {
  const seats = await seatsOf(repo, session);
  if (session.startsAt || !isFormSession(session)) {
    return { seats, isByRollCall: isByRollCall(session) };
  }
  const attendance = await findAttendance(repo, session);
  if (!attendance) return { seats, isByRollCall: false };
  return {
    seats: seats.map((seat) => ({
      ...seat,
      presentAt: attendance.checkedIn.get(seat.voterIdentifier) ?? null,
    })),
    isByRollCall: true,
  };
}

/** The votes of all seats together. */
export const totalWeight = (seats: readonly { weight: number }[]): number =>
  seats.reduce((sum, seat) => sum + seat.weight, 0);

/** The own copy of a vote, or the list of its event as long as it did not open. */
export async function seatsOf(
  repo: VotingRepository,
  session: VotingSession,
  tx?: Tx,
  where: Prisma.VotingTicketWhereInput = {},
): Promise<TicketRow[]> {
  const { id, eventId, isWeighted } = session;
  if (!eventId || session.startsAt || session.resultsPublished) {
    return repo.listTickets({ sessionId: id }, where, tx);
  }
  const seats = await repo.listTickets({ eventId }, where, tx);
  return isWeighted
    ? seats.filter((seat) => seat.weight > 0)
    : seats.map((seat) => ({ ...seat, weight: 1 }));
}
