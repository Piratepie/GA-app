import type { AgendaDto } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import {
  agendaDays,
  agendaDelay,
  agendaTimes,
  currentAndNext,
  daySummary,
  itemClock,
  itemTimes,
} from './times';

const nine = '2027-05-01T09:00:00.000Z';
const noon = '2027-05-01T12:00:00.000Z';

describe('itemTimes', () => {
  it('lets items follow each other until the next time that is filled in', () => {
    const times = itemTimes([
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

  it('moves along with an item that really started later, but not past a time that is filled in', () => {
    const items = [
      { id: 'a', startsAt: nine, startedAt: '2027-05-01T09:20:00.000Z', doneAt: null, minutes: 30 },
      { id: 'b', startsAt: null, startedAt: null, doneAt: null, minutes: 15 },
      { id: 'c', startsAt: noon, startedAt: null, doneAt: null, minutes: null },
    ];
    const at = (now: string) => itemTimes(items, { id: 'a', now }).map((time) => time.startsAt);
    expect(at('2027-05-01T09:30:00.000Z')).toEqual([
      '2027-05-01T09:20:00.000Z',
      '2027-05-01T09:50:00.000Z',
      noon,
    ]);
    // It is over its time now, so the next one cannot have started
    expect(at('2027-05-01T10:05:00.000Z')[1]).toBe('2027-05-01T10:05:00.000Z');
    expect(itemTimes(items, { id: 'a', now: noon })[0]?.endsAt).toBe('2027-05-01T09:50:00.000Z');
  });

  it('counts from when an item was finished', () => {
    const doneAt = '2027-05-01T09:10:00.000Z';
    const [, next] = itemTimes([
      { startsAt: nine, startedAt: nine, doneAt, minutes: 30 },
      { startsAt: null, minutes: 5 },
    ]);
    expect(next?.startsAt).toBe(doneAt);
  });

  it('does not let an item start in the past during a break, until the day is over', () => {
    const items = [
      { startsAt: nine, startedAt: nine, doneAt: '2027-05-01T09:10:00.000Z', minutes: 30 },
      { startsAt: null, minutes: 5 },
    ];
    const next = (now: string) => itemTimes(items, { id: null, now })[1]?.startsAt;
    expect(next('2027-05-01T09:40:00.000Z')).toBe('2027-05-01T09:40:00.000Z');
    expect(next('2027-05-03T09:40:00.000Z')).toBe('2027-05-01T09:10:00.000Z');
  });

  it('does not count from an item that was done before its turn', () => {
    const early = '2027-05-01T09:10:00.000Z';
    const times = itemTimes([
      { startsAt: noon, minutes: 30 },
      { startsAt: null, startedAt: nine, doneAt: early, minutes: 5 },
      { startsAt: null, minutes: 5 },
    ]);
    expect(times[2]?.startsAt).toBe('2027-05-01T12:30:00.000Z');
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

describe('agendaDays', () => {
  const agenda = (extra: Partial<AgendaDto> = {}) =>
    ({
      currentItemId: null,
      now: '2027-01-01T09:00:00.000Z',
      items: [
        { id: 'welcome', startsAt: null, isDone: true },
        { id: 'friday', startsAt: nine, isDone: true },
        { id: 'friday-2', startsAt: null, isDone: true },
        { id: 'saturday', startsAt: '2027-05-02T09:00:00.000Z', isDone: false },
        { id: 'sunday', startsAt: '2027-05-03T09:00:00.000Z', isDone: false },
      ],
      ...extra,
    }) as AgendaDto;
  const ids = (value: AgendaDto, chosen: string | null = null) =>
    agendaDays(value, 'UTC', chosen).rows.map((row) => row.item.id);

  it('opens on the day of the current item, else today, else the first day with something to do', () => {
    expect(agendaDays(agenda(), 'UTC', null).days).toHaveLength(3);
    expect(ids(agenda())).toEqual(['saturday']);
    expect(ids(agenda({ now: '2027-05-03T06:00:00.000Z' }))).toEqual(['sunday']);
    expect(ids(agenda({ now: '2027-05-03T06:00:00.000Z', currentItemId: 'friday-2' }))).toEqual([
      'welcome',
      'friday',
      'friday-2',
    ]);
  });

  it('shows the day that somebody chose, and goes on by itself when that item is gone', () => {
    expect(ids(agenda(), 'sunday')).toEqual(['sunday']);
    expect(ids(agenda(), 'deleted')).toEqual(['saturday']);
  });

  it('keeps the number of an item in the whole agenda', () => {
    expect(agendaDays(agenda(), 'UTC', 'sunday').rows[0]?.index).toBe(4);
  });
});

describe('the delay', () => {
  const agenda = (
    now: string,
    extra: Partial<AgendaDto> = {},
    startedAt = '2027-05-01T09:20:00.000Z',
  ) =>
    ({
      currentItemId: 'opening',
      now,
      items: [
        { id: 'opening', startsAt: nine, startedAt, minutes: 30, isDone: false },
        { id: 'budget', startsAt: null, minutes: 45, isDone: false },
        { id: 'lunch', startsAt: noon, minutes: 60, isDone: false },
      ],
      ...extra,
    }) as AgendaDto;
  const delays = (value: AgendaDto) => agendaTimes(value).map(({ delay }) => delay);

  it('moves along until the next time that is filled in', () => {
    expect(delays(agenda('2027-05-01T09:30:00.000Z'))).toEqual([20, 20, 0]);
    expect(agendaDelay(agenda('2027-05-01T09:30:00.000Z'))).toBe(20);
  });

  it('grows while the current item takes too long', () => {
    expect(agendaDelay(agenda('2027-05-01T10:05:00.000Z'))).toBe(35);
  });

  it('says nothing about an item that was taken up on another day, or before the start', () => {
    const early = agenda('2027-01-01T09:05:00.000Z', {}, '2027-01-01T09:00:00.000Z');
    expect(delays(early)).toEqual([null, null, 0]);
    expect(agendaDelay(early)).toBeNull();
    const [first, ...rest] = agenda(noon).items;
    const items = [{ ...first, startedAt: null }, ...rest] as AgendaDto['items'];
    expect(agendaDelay(agenda(noon, { currentItemId: null, items }))).toBeNull();
  });
});

describe('an agenda without any planned time', () => {
  const agenda = (now: string) =>
    ({
      currentItemId: 'budget',
      now,
      items: [
        { id: 'opening', startsAt: null, startedAt: null, minutes: 15, isDone: true, doneAt: nine },
        { id: 'budget', startsAt: null, startedAt: nine, minutes: 20, isDone: false, doneAt: null },
        { id: 'closing', startsAt: null, startedAt: null, minutes: 5, isDone: false, doneAt: null },
      ],
    }) as unknown as AgendaDto;

  it('says how long the current item goes on after its time', () => {
    expect(agendaDelay(agenda('2027-05-01T09:10:00.000Z'))).toBeNull();
    expect(agendaDelay(agenda('2027-05-01T09:50:00.000Z'))).toBe(30);
  });

  it('is on the day on which it really started', () => {
    const { days, rows } = agendaDays(agenda(noon), 'UTC', null);
    expect(days).toMatchObject([{ date: nine, count: 3 }]);
    expect(daySummary(agenda('2027-05-01T09:10:00.000Z'), rows)).toEqual({
      startsAt: nine,
      endsAt: '2027-05-01T09:25:00.000Z',
      done: 1,
      total: 3,
    });
  });
});

describe('itemClock', () => {
  const at = (time: string) => Date.parse(`2027-05-01T${time}.000Z`);

  it('says how much longer or shorter than planned an item takes', () => {
    expect(itemClock(nine, 10, at('09:12:30'))).toEqual({
      taken: 750,
      planned: 600,
      difference: 150,
    });
    expect(itemClock(nine, 10, at('09:04:00')).difference).toBe(-360);
  });

  it('has no difference without a planned time, and never runs backwards', () => {
    expect(itemClock(nine, null, at('08:59:58'))).toEqual({
      taken: 0,
      planned: null,
      difference: null,
    });
  });
});
