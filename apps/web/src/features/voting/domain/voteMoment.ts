import type { VotingSessionSummaryDto } from '@ga-app/shared';
import { goesOn } from './session';

export type HasMoment = Pick<VotingSessionSummaryDto, 'status' | 'endsAt' | 'plannedOpening'> & {
  startsAt?: string | null;
};

/** The one moment that matters now: when a vote opens, closes or closed, or else since when it is open. */
export function voteMoment(session: HasMoment) {
  const { startsAt, endsAt, plannedOpening } = session;
  if (plannedOpening) return { kind: 'opens', at: plannedOpening.startsAt } as const;
  if (goesOn(session)) {
    if (endsAt) return { kind: 'closes', at: endsAt } as const;
    return startsAt ? ({ kind: 'since', at: startsAt } as const) : null;
  }
  return endsAt ? ({ kind: 'closed', at: endsAt } as const) : null;
}
