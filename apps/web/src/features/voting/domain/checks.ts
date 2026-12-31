import { type VotingSessionDto, VotingSessionType } from '@ga-app/shared';
import { isAbsent, lacksHolder } from './seats';

interface Check {
  id: 'questions' | 'seats' | 'holders' | 'present';
  /** A vote cannot open with something `missing`. An `open` point is only good to know. */
  state: 'done' | 'open' | 'missing';
  /** How many there are or, for the seats that nobody votes with, how many still wait. */
  count: number;
}

/** What has to be there before a vote or a roll call opens. */
export function checksOf({
  type,
  ballots,
  tickets,
}: Pick<VotingSessionDto, 'type' | 'ballots' | 'tickets'>): Check[] {
  const withoutHolder = tickets.filter(lacksHolder).length;
  const checks: Check[] = [];
  if (type !== VotingSessionType.ROLL_CALL) {
    const count = ballots.length;
    checks.push({ id: 'questions', state: count > 0 ? 'done' : 'missing', count });
  }
  checks.push({
    id: 'seats',
    state: tickets.length > 0 ? 'done' : 'missing',
    count: tickets.length,
  });
  if (tickets.length > 0) {
    checks.push({
      id: 'holders',
      state: withoutHolder > 0 ? 'open' : 'done',
      count: withoutHolder,
    });
  }
  // Only known once somebody was checked in at a roll call of the event
  const absent = tickets.filter(isAbsent).length;
  if (absent > 0) checks.push({ id: 'present', state: 'open', count: absent });
  return checks;
}
