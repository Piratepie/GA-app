import type { VotingSessionSummaryDto } from '@ga-app/shared';
import { goesOn, isOver } from './session';
import { voteMoment } from './voteMoment';

type State = Pick<VotingSessionSummaryDto, 'status' | 'type'>;

/** The order of the votes on the voting screen. */
const PHASES = ['open', 'coming', 'over'] as const;
type Phase = (typeof PHASES)[number];

export function phaseOf(session: State): Phase {
  if (goesOn(session)) return 'open';
  return isOver(session) ? 'over' : 'coming';
}

/** What goes on first, then what comes, then what is over. */
export function inOrder<T extends State>(sessions: readonly T[]): T[] {
  const place = (session: T) => PHASES.indexOf(phaseOf(session));
  return [...sessions].sort((a, b) => place(a) - place(b));
}

type Sortable = State &
  Pick<VotingSessionSummaryDto, 'name' | 'endsAt' | 'startsAt' | 'plannedOpening'>;
export interface VoteSort {
  by: 'name' | 'type' | 'date';
  direction: 'up' | 'down';
}

const VALUE: Record<VoteSort['by'], (vote: Sortable) => string> = {
  name: ({ name }) => name,
  type: ({ type }) => type,
  date: (vote) => voteMoment(vote)?.at ?? '',
};

/** The votes with this in their name, of this kind and in this state. */
export function shownSessions<T extends State & { name: string }>(
  sessions: readonly T[],
  filter: { name: string; type: string; state: string },
): T[] {
  const name = filter.name.trim().toLowerCase();
  return sessions.filter(
    (session) =>
      session.name.toLowerCase().includes(name) &&
      (!filter.type || session.type === filter.type) &&
      (!filter.state || goesOn(session) === (filter.state === 'open')),
  );
}

/** As people sorted them, or else in the usual order. */
export function sorted<T extends Sortable>(sessions: readonly T[], sort: VoteSort | null): T[] {
  if (!sort) return inOrder(sessions);
  const value = VALUE[sort.by];
  const sign = sort.direction === 'up' ? 1 : -1;
  return [...sessions].sort((a, b) => sign * value(a).localeCompare(value(b)));
}
