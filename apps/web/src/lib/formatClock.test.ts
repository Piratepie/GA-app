import { expect, it } from 'vitest';
import { formatClock } from './formatClock';

it.each([
  [245, '4:05'],
  [-245, '4:05'],
  [3599, '59:59'],
  [3600, '1:00:00'],
  [33_712, '9:21:52'],
])('writes %i seconds as %s', (seconds, text) => {
  expect(formatClock(seconds)).toBe(text);
});
