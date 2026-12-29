import type { VotingSessionDto } from '@ga-app/shared';
import { expect, it } from 'vitest';
import { checkVote } from './checks';

const seat = (holderUserId: string | null, other = {}) => ({
  holderUserId,
  holderEmail: null,
  isGuest: false,
  ...other,
});
const states = (session: object) =>
  Object.fromEntries(checkVote(session as VotingSessionDto).map(({ id, state }) => [id, state]));

it('says what an empty draft still needs', () => {
  expect(states({ status: 'DRAFT', ballots: [], tickets: [] })).toEqual({
    ballots: 'missing',
    seats: 'missing',
    holders: 'ok',
    published: 'missing',
  });
});

it('warns about seats that nobody can vote with, but not about guests or invited people', () => {
  const ready = { status: 'READY', ballots: [{}] };
  const reachable = [seat('anna'), seat(null, { isGuest: true }), seat(null, { holderEmail: 'a' })];
  expect(states({ ...ready, tickets: reachable })).toMatchObject({ holders: 'ok' });
  const checks = checkVote({
    ...ready,
    tickets: [...reachable, seat(null)],
  } as unknown as VotingSessionDto);
  expect(checks.find(({ id }) => id === 'holders')).toMatchObject({ state: 'warning', count: 1 });
});
