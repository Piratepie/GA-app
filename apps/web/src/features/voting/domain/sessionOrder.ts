import {
  VotingSessionStatus,
  type VotingSessionSummaryDto,
  VotingSessionType,
} from '@ga-app/shared';
import { isOver } from './session';

type State = Pick<VotingSessionSummaryDto, 'status' | 'type'>;

/** Whether people can take part right now. A roll call never starts: it is open once published. */
export const goesOn = ({ status, type }: State): boolean =>
  status === VotingSessionStatus.OPEN ||
  (type === VotingSessionType.ROLL_CALL && status === VotingSessionStatus.READY);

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

/** The votes with this in their name and of this kind. */
export function shownSessions<T extends State & { name: string }>(
  sessions: readonly T[],
  filter: { name: string; type: string },
): T[] {
  const name = filter.name.trim().toLowerCase();
  return sessions.filter(
    (session) =>
      session.name.toLowerCase().includes(name) && (!filter.type || session.type === filter.type),
  );
}
