import type { VotingSessionDto } from '@ga-app/shared';
import { expect, it } from 'vitest';
import { checksOf } from './checks';

const seat = (blockedBy: string | null = null) => ({ blockedBy });
const checks = (session: object) => checksOf(session as VotingSessionDto);

it('needs a question and a voter, and a roll call only voters', () => {
  const missing = (type: string) =>
    checks({ ballots: [], tickets: [], type }).flatMap(({ id, state }) =>
      state === 'missing' ? [id] : [],
    );
  expect(missing('FORM_SECRET')).toEqual(['questions', 'seats']);
  expect(missing('ROLL_CALL')).toEqual(['seats']);
});

it('warns about seats that nobody can vote with', () => {
  const holders = (tickets: object[]) =>
    checks({ type: 'FORM_SECRET', ballots: [{}], tickets }).find(({ id }) => id === 'holders');
  expect(holders([seat()])).toMatchObject({ state: 'done' });
  expect(holders([seat(), seat('NO_VOTER')])).toMatchObject({ state: 'open', count: 1 });
});

it('says how many seats were absent at the roll call', () => {
  const tickets = [seat(), seat('NOT_PRESENT')];
  expect(checks({ type: 'FORM_SECRET', ballots: [{}], tickets })).toContainEqual({
    id: 'present',
    state: 'open',
    count: 1,
  });
});
