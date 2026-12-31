import { describe, expect, it } from 'vitest';
import { nowVote } from './nowVote';

const item = {
  startedAt: '2027-05-01T10:00:00.000Z',
  votingSession: { id: 'own', name: 'Budget' },
} as Parameters<typeof nowVote>[1];
const vote = (id: string, status: 'READY' | 'OPEN' | 'ENDED', startsAt: string | null = null) => ({
  id,
  status,
  startsAt,
});

describe('nowVote', () => {
  it('shows the topic until the vote of the item opens, and then its vote and result', () => {
    expect(nowVote([vote('own', 'READY')], item, true)).toBeUndefined();
    expect(nowVote([vote('own', 'READY')], item, false)?.id).toBe('own');
    expect(nowVote([vote('own', 'OPEN')], item, true)?.id).toBe('own');
    expect(nowVote([vote('own', 'ENDED')], item, true)?.id).toBe('own');
  });

  it('shows a vote that opened during the item, but not one that was open before', () => {
    expect(nowVote([vote('new', 'OPEN', '2027-05-01T10:05:00.000Z')], item, true)?.id).toBe('new');
    expect(nowVote([vote('old', 'OPEN', '2027-04-20T10:00:00.000Z')], item, true)).toBeUndefined();
  });

  it('shows an open vote rather than the one of the item that is over', () => {
    const votes = [vote('own', 'ENDED'), vote('new', 'OPEN', '2027-05-01T10:05:00.000Z')];
    expect(nowVote(votes, item, true)?.id).toBe('new');
  });

  it('shows no vote between two items', () => {
    expect(nowVote([vote('new', 'OPEN', item?.startedAt)], undefined, false)).toBeUndefined();
  });
});
