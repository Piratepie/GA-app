import type { AgendaDto } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { currentAndNext, plannedTimes } from './times';

const nine = '2027-05-01T09:00:00.000Z';
const noon = '2027-05-01T12:00:00.000Z';

describe('plannedTimes', () => {
  it('lets items follow each other until the next time that is filled in', () => {
    const times = plannedTimes([
      { startsAt: null, minutes: 10 },
      { startsAt: nine, minutes: 30 },
      { startsAt: null, minutes: 45 },
      { startsAt: noon, minutes: null },
      { startsAt: null, minutes: 15 },
    ]);
    expect(times).toEqual([
      { startsAt: null, endsAt: null },
      { startsAt: nine, endsAt: '2027-05-01T09:30:00.000Z' },
      { startsAt: '2027-05-01T09:30:00.000Z', endsAt: '2027-05-01T10:15:00.000Z' },
      { startsAt: noon, endsAt: null },
      { startsAt: null, endsAt: null },
    ]);
  });
});

describe('currentAndNext', () => {
  const agenda = (now: string, currentItemId: string | null = null) =>
    ({
      currentItemId,
      now,
      items: [
        { id: 'opening', startsAt: nine, minutes: 30, isDone: currentItemId === null },
        { id: 'budget', startsAt: noon, minutes: null, isDone: false },
      ],
    }) as AgendaDto;

  it('says during a break when the next item starts, in the time zone of the app', () => {
    const { current, next, nextTime } = currentAndNext(agenda(nine), 'Europe/Brussels');
    expect(current).toBeUndefined();
    expect(next?.id).toBe('budget');
    expect(nextTime).toMatch(/^(2:00|14:00)/);
  });

  it('adds the day when that is not today', () => {
    const { nextTime } = currentAndNext(agenda('2027-04-30T09:00:00.000Z'), 'Europe/Brussels');
    expect(nextTime).toContain('Saturday');
  });

  it('does not send people back at a time that has passed', () => {
    expect(currentAndNext(agenda('2027-05-01T12:01:00.000Z'), 'UTC').nextTime).toBeFalsy();
  });

  it('finds the item after the current one', () => {
    const { index, next, currentTime } = currentAndNext(agenda(nine, 'opening'), 'UTC');
    expect([index, next?.id]).toEqual([0, 'budget']);
    expect(currentTime).toContain('9:30');
  });
});
