import { evaluateQuorum, type QuorumDto, QuorumSchema } from '@ga-app/shared';
import type { Prisma, VotingSession } from '../../generated/prisma/client.js';
import type { Tx, VotingRepository } from './repository.js';

/**
 * Who is present for this vote. A vote uses the roll call of the same event in which somebody was
 * checked in last. Null when there is none, or when the vote has no event: another roll call without
 * an event can be of a meeting long ago. Then the app cannot know.
 */
export async function findQuorum(
  repo: VotingRepository,
  session: VotingSession,
  tx?: Tx,
): Promise<QuorumDto | null> {
  const rollCall =
    session.type === 'ROLL_CALL'
      ? session
      : session.eventId && (await repo.findCurrentRollCall(session.eventId, tx));
  if (!rollCall) return null;
  const present = new Map(
    (await repo.listTickets(rollCall.id, {}, tx)).map((seat) => [
      seat.voterIdentifier,
      seat.presentAt !== null,
    ]),
  );
  // The seats and weights of the vote itself count, because they can differ from the roll call.
  const seats = await repo.listTickets(session.id, {}, tx);
  return {
    rule: session.quorumRule,
    ...evaluateQuorum(
      session.quorumRule,
      seats.map((seat) => ({
        weight: seat.weight,
        isPresent: present.get(seat.voterIdentifier) ?? false,
      })),
    ),
    seatsNotOnRollCall: seats.filter((seat) => !present.has(seat.voterIdentifier)).length,
    rollCallName: rollCall.name,
  };
}

/** The quorum as it was when the vote started, kept with the results. */
export function storedQuorum(value: Prisma.JsonValue | null): QuorumDto | null {
  return value === null ? null : QuorumSchema.parse(value);
}
