import type { VotingSessionStatus, VotingSessionType } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { inOrder, phaseOf, shownSessions } from './sessionOrder';

const vote = (
  name: string,
  status: VotingSessionStatus,
  type: VotingSessionType = 'FORM_SECRET',
) => ({ name, status, type });

const votes = [
  vote('Old budget', 'PUBLISHED'),
  vote('Board', 'DRAFT'),
  vote('Budget', 'OPEN'),
  vote('Attendance', 'READY', 'ROLL_CALL'),
];
const names = (list: { name: string }[]) => list.map(({ name }) => name);
const all = { name: '', type: '' };

describe('the list of votes', () => {
  it('starts with what goes on, also a roll call people can check in to', () => {
    expect(names(inOrder(votes))).toEqual(['Budget', 'Attendance', 'Board', 'Old budget']);
  });

  it('filters by name and kind', () => {
    expect(names(shownSessions(votes, { ...all, name: ' budget' }))).toEqual([
      'Old budget',
      'Budget',
    ]);
    expect(names(shownSessions(votes, { ...all, type: 'ROLL_CALL' }))).toEqual(['Attendance']);
  });

  it('puts every vote under what is open, what comes or what is over', () => {
    expect(votes.map(phaseOf)).toEqual(['over', 'coming', 'open', 'open']);
  });
});
