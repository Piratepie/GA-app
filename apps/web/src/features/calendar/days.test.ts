import { describe, expect, it } from 'vitest';
import { addMonths, daysOf, itemsOn, weeksOf } from './days';

const ZONE = 'Europe/Brussels';
const timed = (startsAt: string, endsAt: string | null = null) => ({
  startsAt,
  endsAt,
  isAllDay: false,
});

describe('calendar days', () => {
  it('fills a month with whole weeks that start on Monday', () => {
    const weeks = weeksOf('2027-05');
    expect(weeks[0]?.[0]).toBe('2027-04-26');
    expect(weeks.at(-1)?.at(-1)).toBe('2027-06-06');
    expect(weeks).toHaveLength(6);
    // Starts on a Monday and has exactly four weeks
    expect(weeksOf('2027-02')).toHaveLength(4);
  });

  it('goes over the end of a year', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
  });

  it('uses the day in the time zone of the app', () => {
    expect(daysOf(timed('2027-03-10T23:30:00.000Z'), ZONE).first).toBe('2027-03-11');
    const evening = timed('2027-03-10T19:00:00.000Z', '2027-03-10T23:00:00.000Z');
    expect(daysOf(evening, ZONE)).toEqual({ first: '2027-03-10', last: '2027-03-10' });
  });

  it('shows something of several days on each of them', () => {
    const assembly = {
      startsAt: '2027-05-13T00:00:00.000Z',
      endsAt: '2027-05-16T00:00:00.000Z',
      isAllDay: true,
    };
    const days = weeksOf('2027-05').flat();
    expect(days.filter((day) => itemsOn([assembly], day, ZONE).length > 0)).toEqual([
      '2027-05-13',
      '2027-05-14',
      '2027-05-15',
      '2027-05-16',
    ]);
  });
});
