import fs from 'node:fs';
import type { CalendarItemDto } from '@ga-app/shared';
import ICAL from 'ical.js';
import { describe, expect, it } from 'vitest';
import { loggablePath } from '../../src/core/loggable-path.js';
import { toIcal } from '../../src/features/calendar/feed.js';
import { AUTOMATIC_TITLES, NO_TITLE } from '../../src/features/calendar/texts.js';

const ITEM: CalendarItemDto = {
  id: 'one',
  source: 'MANUAL',
  type: 'EVENT',
  name: 'Registration',
  startsAt: '2027-03-10T10:00:00.000Z',
  endsAt: null,
  isAllDay: false,
  location: '',
  target: '',
  action: '',
  actionColor: null,
  eventId: null,
  eventName: null,
  calendarName: null,
  links: [],
};
const fileOf = (item: Partial<CalendarItemDto>, name = 'Assembly') =>
  toIcal([{ ...ITEM, ...item }], {
    name,
    urlOf: (path) => `https://ga.example.org${path}`,
    timezone: 'Europe/Brussels',
    now: new Date('2027-01-01T00:00:00Z'),
  });
const read = (item: Partial<CalendarItemDto>) => {
  const event = new ICAL.Component(ICAL.parse(fileOf(item))).getFirstSubcomponent('vevent');
  if (!event) throw new Error('No event in the file');
  return (name: string) => event.getFirstPropertyValue(name)?.toString() ?? null;
};
const LINK = { type: 'TOPIC', id: 'a', name: 'Budget' } as const;

describe('The calendar as an iCal file', () => {
  it('gives a moment in UTC, with a link to the app', () => {
    const value = read({ endsAt: '2027-03-10T11:30:00.000Z', location: 'Hall 2', action: 'Sign' });
    expect(value('uid')).toBe('one@ga.example.org');
    expect(value('dtstart')).toBe('2027-03-10T10:00:00Z');
    expect(value('dtend')).toBe('2027-03-10T11:30:00Z');
    expect(value('location')).toBe('Hall 2');
    expect(value('description')).toBe('Sign\nhttps://ga.example.org/calendar/one');
  });

  it('ends whole days on the day after the last one', () => {
    const isAllDay = true;
    const one = read({ isAllDay, startsAt: '2027-02-28T00:00:00.000Z' });
    expect([one('dtstart'), one('dtend')]).toEqual(['2027-02-28', '2027-03-01']);
    const more = read({ isAllDay, endsAt: '2027-03-12T00:00:00.000Z' });
    expect([more('dtstart'), more('dtend')]).toEqual(['2027-03-10', '2027-03-13']);
  });

  it('keeps what somebody types inside its own field', () => {
    const name = `Vote; "A", B\\C\r\nEND:VEVENT\nBEGIN:VEVENT ${'é🎉'.repeat(60)}`;
    const file = fileOf({ name });
    expect(file.match(/^BEGIN:VEVENT/gm)).toHaveLength(1);
    expect(read({ name })('summary')?.replace('\r', '')).toBe(name.replace('\r', ''));
    for (const line of file.split('\r\n')) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  });

  it('escapes the name of the calendar', () => {
    expect(fileOf({}, 'ESN, Spring\\Autumn\nEND:VCALENDAR')).toContain(
      '\r\nX-WR-CALNAME;VALUE=TEXT:ESN\\, Spring\\\\Autumn\\nEND:VCALENDAR\r\n',
    );
  });

  it('names automatic dates, and opens the day in the time zone of the app', () => {
    const item = {
      id: 'TOPIC:x',
      source: 'TOPIC',
      type: 'DEADLINE',
      name: 'Cost $& more',
    } as const;
    const startsAt = '2027-03-10T23:30:00.000Z';
    const one = read({ ...item, startsAt, links: [LINK] });
    expect(one('summary')).toBe('Questions close: Cost $& more');
    expect(one('url')).toBe('https://ga.example.org/calendar?day=2027-03-11');
    expect(read({ ...item, links: [LINK, LINK] })('summary')).toBe('Questions close for 2 topics');
    expect(read({ source: 'GOOGLE', name: '' })('summary')).toBe(NO_TITLE);
  });

  it('uses the same words as the app', () => {
    const file = new URL('../../../web/src/locales/en/translation.json', import.meta.url);
    const { calendar } = JSON.parse(fs.readFileSync(file, 'utf8'));
    const texts = Object.entries(AUTOMATIC_TITLES).flatMap(([source, text]) =>
      typeof text === 'string'
        ? [[source, text]]
        : Object.entries(text).map(([count, value]) => [`${source}_${count}`, value]),
    );
    expect(Object.fromEntries(texts)).toEqual(calendar.automatic);
    expect(NO_TITLE).toBe(calendar.google.noTitle);
  });
});

it('keeps the address of a subscription out of the log', () => {
  expect(loggablePath('/api/v1/calendar/subscription/abc.ics')).toBe(
    '/api/v1/calendar/subscription/...',
  );
  expect(loggablePath('/api/v1/calendar/subscription')).toBe('/api/v1/calendar/subscription');
});
