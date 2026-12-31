import type { VotingSessionSummaryDto } from '@ga-app/shared';
import { expect, it } from 'vitest';
import { motionVote, reusableVotes } from './votes';

it('makes a vote about a person secret, and a procedural vote public', () => {
  expect(motionVote({ kind: 'EXCLUDE' }, 'event', 'Vote').type).toBe('FORM_SECRET');
  expect(motionVote({ kind: 'HOLD_VOTE' }, 'event', 'Vote').type).toBe('FORM_PUBLIC');
});

it('offers the voters of votes that somebody manages, the newest first', () => {
  const vote = (id: string, canManage: boolean) =>
    ({ id, canManage, createdAt: `2027-05-0${id}` }) as VotingSessionSummaryDto;
  const votes = [vote('1', true), vote('2', false), vote('3', true)];
  expect(reusableVotes(votes).map(({ id }) => id)).toEqual(['3', '1']);
});
