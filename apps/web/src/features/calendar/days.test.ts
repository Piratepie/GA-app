import { describe, expect, it } from 'vitest';
import { addMonths, weeksOf } from '@/lib/calendarDays';
import { daysOf, formatHours, formatShortMonth, itemsOn, placesOf } from './days';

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

  it('says next to the day only what the day does not say', () => {
    const day = { startsAt: '2027-05-13T00:00:00.000Z', endsAt: null, isAllDay: true };
    expect(formatHours(day, ZONE)).toBe('Thu');
    expect(formatHours(timed('2027-03-10T19:00:00.000Z'), ZONE)).toMatch(/^Wed 8:00\sPM$/);
    const days = formatHours({ ...day, endsAt: '2027-05-16T00:00:00.000Z' }, ZONE);
    expect(days).toContain('13');
    expect(days).toContain('16');
  });

  it('adds the year to a month only when it could be another one', () => {
    expect(formatShortMonth('2026-02-01', '2026-12-25')).toBe('Feb');
    expect(formatShortMonth('2027-01-05', '2026-12-25')).toBe('Jan');
    expect(formatShortMonth('2025-12-05', '2026-12-25')).toBe('Dec 2025');
    expect(formatShortMonth('2027-12-05', '2026-12-25')).toBe('Dec 2027');
  });
});

describe('placesOf', () => {
  const week = ['2027-05-03', '2027-05-04', '2027-05-05'];
  const item = (name: string, startsAt: string, endsAt: string | null = null) => ({
    name,
    startsAt: `${startsAt}T00:00:00Z`,
    endsAt: endsAt && `${endsAt}T00:00:00Z`,
    isAllDay: true,
  });
  const names = (items: ReturnType<typeof item>[]) =>
    placesOf(week, items, 'UTC').map((day) => day.map((segment) => segment?.item.name ?? null));

  it('keeps an item of a few days at the same height, above what takes one day', () => {
    expect(
      names([item('Deadline', '2027-05-03'), item('Assembly', '2027-05-03', '2027-05-04')]),
    ).toEqual([['Assembly', 'Deadline'], ['Assembly'], []]);
  });

  it('leaves a place free next to something that goes on', () => {
    expect(
      names([
        item('A', '2027-05-03', '2027-05-04'),
        item('B', '2027-05-04', '2027-05-05'),
        item('C', '2027-05-05'),
      ]),
    ).toEqual([['A'], ['A', 'B'], ['C', 'B']]);
  });

  it('says where an item starts and ends, also outside this week', () => {
    const [first, , last] = placesOf(week, [item('Long', '2027-05-01', '2027-05-05')], 'UTC');
    expect(first?.[0]).toMatchObject({ length: 3, startsHere: false, endsHere: true });
    expect(last?.[0]).toMatchObject({ length: 0, endsHere: true });
  });
});
