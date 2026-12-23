import type { VotingSessionStatus } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { selectCurrentVotes } from './currentVotes';

const vote = (id: string, status: VotingSessionStatus, eventId: string | null = 'ga') => ({
  id,
  status,
  eventId,
});
const ids = (votes: { id: string }[]) => votes.map(({ id }) => id);

describe('selectCurrentVotes', () => {
  it('shows open votes of this event or of no event, and leaves out the rest', () => {
    const votes = [
      vote('open', 'OPEN'),
      vote('no-event', 'OPEN', null),
      vote('elsewhere', 'OPEN', 'other'),
      vote('ended', 'ENDED'),
      vote('ready', 'READY'),
    ];
    expect(ids(selectCurrentVotes(votes, 'ga', null))).toEqual(['open', 'no-event']);
  });

  it.each(['READY', 'OPEN', 'ENDED', 'PUBLISHED'] as const)(
    'keeps the vote of the current item when it is %s',
    (status) => {
      expect(ids(selectCurrentVotes([vote('linked', status)], 'ga', 'linked'))).toEqual(['linked']);
    },
  );

  it.each(['DRAFT', 'SCHEDULED'] as const)('does not show the vote of the item as %s', (status) => {
    expect(selectCurrentVotes([vote('linked', status)], 'ga', 'linked')).toEqual([]);
  });

  it('puts an open vote before the finished vote of the item', () => {
    const votes = [vote('linked', 'PUBLISHED'), vote('open', 'OPEN')];
    expect(ids(selectCurrentVotes(votes, 'ga', 'linked'))).toEqual(['open', 'linked']);
  });
});
