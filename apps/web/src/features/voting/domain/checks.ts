import type { VotingSessionDto } from '@ga-app/shared';
import { lacksHolder } from './seats';
import { isPublished } from './session';

/** The server refuses to start without the needed ones. The rest is only a warning. */
export type CheckState = 'ok' | 'missing' | 'warning';

export interface Check {
  id: 'published' | 'ballots' | 'seats' | 'holders';
  state: CheckState;
  count: number;
  /** The part of the page where this is solved. */
  tab?: 'ballots' | 'voters';
}

/** What a vote needs before it can start. */
export function checkVote({
  status,
  ballots,
  tickets,
}: Pick<VotingSessionDto, 'status' | 'ballots' | 'tickets'>): Check[] {
  const withoutHolder = tickets.filter(lacksHolder).length;
  const needed = (isMet: boolean): CheckState => (isMet ? 'ok' : 'missing');
  return [
    { id: 'ballots', state: needed(ballots.length > 0), count: ballots.length, tab: 'ballots' },
    { id: 'seats', state: needed(tickets.length > 0), count: tickets.length, tab: 'voters' },
    {
      id: 'holders',
      state: withoutHolder > 0 ? 'warning' : 'ok',
      count: withoutHolder,
      tab: 'voters',
    },
    { id: 'published', state: needed(isPublished({ status })), count: 1 },
  ];
}
