import type { VotingTicketDto } from '@ga-app/shared';
import { expect, it } from 'vitest';
import { shownSeats } from './seats';

const seat = (label: string, rest: Partial<VotingTicketDto> = {}) =>
  ({
    id: label,
    label,
    voterIdentifier: label,
    holderUserId: null,
    holderName: null,
    holderEmail: null,
    isGuest: false,
    votedAt: null,
    blockedBy: null,
    ...rest,
  }) as VotingTicketDto;

const seats = [
  seat('Italy', { holderUserId: 'marco', holderName: 'Marco', votedAt: '2027-05-01T10:00:00Z' }),
  seat('Malta', { holderUserId: 'marco', holderName: 'Marco' }),
  seat('Spain', { blockedBy: 'NO_VOTER' }),
  seat('Malta 2', { holderUserId: 'rosa', blockedBy: 'NOT_PRESENT' }),
  seat('Guest', { isGuest: true }),
];
const names = (...args: [Parameters<typeof shownSeats>[1], string?]) =>
  shownSeats(seats, args[0], args[1] ?? '').map(({ label }) => label);

it('finds the seats that still need something', () => {
  expect(names('all')).toHaveLength(5);
  expect(names('noHolder')).toEqual(['Spain']);
  expect(names('notVoted')).toEqual(['Malta', 'Guest']);
  expect(names('absent')).toEqual(['Malta 2']);
});

it('also searches in who votes', () => {
  expect(names('all', ' marco')).toEqual(['Italy', 'Malta']);
  expect(names('notVoted', 'marco')).toEqual(['Malta']);
});
