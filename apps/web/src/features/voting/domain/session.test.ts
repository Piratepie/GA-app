import { VotingSessionStatusSchema } from '@ga-app/shared';
import { expect, it } from 'vitest';
import { isOver, isPublished } from './session';

const statusesWhere = (rule: typeof isOver) =>
  VotingSessionStatusSchema.options.filter((status) => rule({ status }));

it('shows a vote to members from the moment it is ready', () => {
  expect(statusesWhere(isPublished)).toEqual(['READY', 'OPEN', 'ENDED', 'PUBLISHED']);
});

it('is over when nobody can vote any more, also before the results are out', () => {
  expect(statusesWhere(isOver)).toEqual(['ENDED', 'PUBLISHED']);
});
