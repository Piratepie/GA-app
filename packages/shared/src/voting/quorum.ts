import type { QuorumRule } from '../schemas/voting.js';

export interface QuorumSeat {
  weight: number;
  isPresent: boolean;
}

export interface QuorumCount {
  isMet: boolean;
  presentSeats: number;
  totalSeats: number;
  presentWeight: number;
  totalWeight: number;
}

/**
 * Whether it is certain that too few were present, so that nothing was decided (Statutes 33.6).
 * With seats that were not on the roll call at all, the app cannot know, and only warns.
 */
export function lacksQuorum(
  quorum: { isMet: boolean; seatsNotOnRollCall: number } | null | undefined,
): boolean {
  return quorum?.isMet === false && quorum.seatsNotOnRollCall === 0;
}

/** Counts who is present and compares it with the rule, in whole numbers only. */
export function evaluateQuorum(rule: QuorumRule, seats: readonly QuorumSeat[]): QuorumCount {
  const present = seats.filter((seat) => seat.isPresent);
  const weightOf = (list: readonly QuorumSeat[]) =>
    list.reduce((sum, seat) => sum + BigInt(seat.weight), 0n);
  const count = {
    presentSeats: BigInt(present.length),
    totalSeats: BigInt(seats.length),
    presentWeight: weightOf(present),
    totalWeight: weightOf(seats),
  };
  return {
    isMet: isMet(rule, count),
    presentSeats: present.length,
    totalSeats: seats.length,
    presentWeight: Number(count.presentWeight),
    totalWeight: Number(count.totalWeight),
  };
}

function isMet(
  rule: QuorumRule,
  count: Record<'presentSeats' | 'totalSeats' | 'presentWeight' | 'totalWeight', bigint>,
): boolean {
  switch (rule) {
    case 'HALF_OF_VOTES':
      return 2n * count.presentWeight > count.totalWeight;
    case 'HALF_OF_SEATS':
      return 2n * count.presentSeats > count.totalSeats;
    case 'FOUR_FIFTHS_OF_SEATS':
      return count.totalSeats > 0n && 5n * count.presentSeats >= 4n * count.totalSeats;
    case 'NONE':
      return true;
  }
}
