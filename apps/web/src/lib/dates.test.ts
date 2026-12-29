import { expect, it } from 'vitest';
import { formatMoment, formatTime } from './dates';

it('shows the time of today, and the day of anything older', () => {
  const now = new Date('2026-05-02T10:00:00Z');
  const today = '2026-05-02T08:15:00Z';
  const yesterday = '2026-05-01T08:15:00Z';
  expect(formatMoment(today, 'Europe/Brussels', now)).toBe(formatTime(today, 'Europe/Brussels'));
  expect(formatMoment(yesterday, 'Europe/Brussels', now)).not.toBe(
    formatTime(yesterday, 'Europe/Brussels'),
  );
});

it('follows the day of the event, not of the browser', () => {
  // Already the next day in Brussels
  const late = '2026-05-01T22:30:00Z';
  const now = new Date('2026-05-02T10:00:00Z');
  expect(formatMoment(late, 'Europe/Brussels', now)).toBe(formatTime(late, 'Europe/Brussels'));
});
