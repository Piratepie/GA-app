import { describe, expect, it } from 'vitest';
import { icalPathOf } from '../../src/features/calendar/google-address.js';
import { toDescription } from '../../src/features/calendar/google-description.js';
import { readIcal } from '../../src/features/calendar/ical.js';

describe('Address of a Google Calendar', () => {
  const ID = 'c_123@group.calendar.google.com';
  const google = 'https://calendar.google.com/calendar';
  const publicPath = '/calendar/ical/c_123%40group.calendar.google.com/public/basic.ics';

  it.each([
    [`${google}/ical/c_123%40group.calendar.google.com/public/basic.ics`, publicPath],
    [
      `${google}/ical/c_123%40group.calendar.google.com/private-0a1b2c/basic.ics`,
      '/calendar/ical/c_123%40group.calendar.google.com/private-0a1b2c/basic.ics',
    ],
    [`${google}/u/0?cid=${Buffer.from(ID).toString('base64url')}`, publicPath],
    [`${google}?cid=${Buffer.from(ID).toString('base64url')}`, publicPath],
    [`${google}/embed?src=${encodeURIComponent(ID)}&ctz=Europe%2FBrussels`, publicPath],
  ])('understands %s', (address, path) => {
    expect(icalPathOf(address)).toBe(path);
  });

  it.each([
    'our calendar',
    'http://127.0.0.1:5432/calendar/ical/a%40b.c/public/basic.ics',
    'https://calendar.google.com.evil.example/calendar/ical/a%40b.c/public/basic.ics',
    'https://calendar.google.com@evil.example/calendar/ical/a%40b.c/public/basic.ics',
    'file:///calendar/ical/a%40b.c/public/basic.ics',
    `${google}/ical/..%2F..%2Fsecret%40b.c/public/basic.ics`,
    `${google}/ical/%E0%A4%A/public/basic.ics`,
    `${google}/u/0/r/month`,
    'https://calendar.google.com/',
  ])('refuses %s', (address) => {
    expect(icalPathOf(address)).toBeNull();
  });
});

const AMSTERDAM = `BEGIN:VTIMEZONE
TZID:Europe/Amsterdam
BEGIN:DAYLIGHT
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
TZNAME:CEST
DTSTART:19700329T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
TZNAME:CET
DTSTART:19701025T030000
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
END:STANDARD
END:VTIMEZONE`;

const event = (uid: string, ...lines: string[]) =>
  ['BEGIN:VEVENT', `UID:${uid}`, `SUMMARY:${uid}`, ...lines, 'END:VEVENT'].join('\n');

const read = (events: string[], timeoutMs?: number) =>
  readIcal(
    {
      text: ['BEGIN:VCALENDAR', AMSTERDAM, ...events, 'END:VCALENDAR'].join('\n'),
      from: new Date('2027-03-01T00:00:00Z'),
      to: new Date('2027-05-01T00:00:00Z'),
    },
    timeoutMs,
  );

describe('Description of an event', () => {
  it.each([
    [
      'Ask Paula <paula@esn.test>\nor <https://esn.test/x>',
      'Ask Paula &lt;paula@esn.test&gt;<br />or &lt;https://esn.test/x&gt;',
    ],
    [
      '<b>Bring</b> boots\nAsk <paula@esn.test>',
      '<b>Bring</b> boots<br />Ask &lt;paula@esn.test&gt;',
    ],
    ['Hi<script>alert(1)</script><img src="https://x.test/a.png"><br>', 'Hi<br />'],
    ['-::~:~::~:-\nJoin: https://meet.test\n-::~:~::~:-', 'Join: https://meet.test'],
  ])('keeps the text of %j', (text, html) => {
    expect(toDescription(text)).toBe(html);
  });
});

describe('Reading an iCal file', () => {
  it('reads times in a time zone, whole days and texts', async () => {
    const events = await read([
      event(
        'Plenary',
        'DTSTART;TZID=Europe/Amsterdam:20270401T090000',
        'DTEND;TZID=Europe/Amsterdam:20270401T103000',
        'LOCATION:Aula\\, first floor',
        'DESCRIPTION:Bring\\nyour badge',
      ),
      event('Assembly', 'DTSTART;VALUE=DATE:20270402', 'DTEND;VALUE=DATE:20270405'),
      event('Arrival', 'DTSTART;VALUE=DATE:20270401', 'DTEND;VALUE=DATE:20270402'),
      event('Call', 'DTSTART:20270310T180000Z', 'DTEND:20270310T190000Z'),
    ]);
    expect(events).toMatchObject([
      { name: 'Call', startsAt: new Date('2027-03-10T18:00:00Z'), isAllDay: false },
      { name: 'Arrival', startsAt: new Date('2027-04-01T00:00:00Z'), endsAt: null, isAllDay: true },
      {
        name: 'Plenary',
        location: 'Aula, first floor',
        description: 'Bring\nyour badge',
        startsAt: new Date('2027-04-01T07:00:00Z'),
        endsAt: new Date('2027-04-01T08:30:00Z'),
      },
      {
        name: 'Assembly',
        startsAt: new Date('2027-04-02T00:00:00Z'),
        endsAt: new Date('2027-04-04T00:00:00Z'),
      },
    ]);
  });

  it('repeats an event at the same local time, with moved, renamed and cancelled ones', async () => {
    const at = (day: string) => `;TZID=Europe/Amsterdam:${day}T200000`;
    const end = (day: string) => `DTEND;TZID=Europe/Amsterdam:${day}T210000`;
    const events = await read([
      event(
        'Team call',
        `DTSTART${at('20200106')}`,
        end('20200106'),
        'RRULE:FREQ=WEEKLY;UNTIL=20270412T215959Z;BYDAY=MO',
        `EXDATE${at('20270315')}`,
      ),
      [
        'BEGIN:VEVENT',
        'UID:Team call',
        'SUMMARY:Long team call',
        `RECURRENCE-ID${at('20270322')}`,
        `DTSTART${at('20270323')}`,
        end('20270323'),
        'END:VEVENT',
      ].join('\n'),
    ]);
    expect(events.map(({ name, startsAt }) => [name, startsAt.toISOString()])).toEqual([
      ['Team call', '2027-03-01T19:00:00.000Z'],
      ['Team call', '2027-03-08T19:00:00.000Z'],
      ['Long team call', '2027-03-23T19:00:00.000Z'],
      // Summer time began on 28 March
      ['Team call', '2027-03-29T18:00:00.000Z'],
      ['Team call', '2027-04-05T18:00:00.000Z'],
      ['Team call', '2027-04-12T18:00:00.000Z'],
    ]);
    expect(new Set(events.map(({ key }) => key)).size).toBe(6);
  });

  it('leaves out what is private, cancelled or outside the period', async () => {
    const date = 'DTSTART:20270310T180000Z';
    const events = await read([
      event('Dentist', date, 'CLASS:PRIVATE'),
      event('Secret', date, 'CLASS:CONFIDENTIAL'),
      event('Cancelled', date, 'STATUS:CANCELLED'),
      event('Earlier', 'DTSTART:20270227T180000Z', 'DTEND:20270227T190000Z'),
      event('Later', 'DTSTART:20270501T000000Z'),
      event('Started earlier', 'DTSTART:20270228T180000Z', 'DTEND:20270301T190000Z'),
      event('Broken', 'DTSTART:tomorrow'),
      event('Wrong rule', date, 'RRULE:FREQ=WEEKLY;BYDAY=XX'),
      event('Unknown zone', 'DTSTART;TZID=Nowhere/Land:20270310T180000'),
      event('Normal', date, 'CLASS:PUBLIC'),
    ]);
    expect(events.map(({ name }) => name)).toEqual(['Started earlier', 'Normal']);
  });

  it('knows a time zone that the file only names', async () => {
    const events = await read([
      event('Winter', 'DTSTART;TZID=America/New_York:20270310T090000'),
      event('Summer', 'DTSTART;TZID=America/New_York:20270410T090000'),
    ]);
    expect(events.map(({ startsAt }) => startsAt.toISOString())).toEqual([
      '2027-03-10T14:00:00.000Z',
      '2027-04-10T13:00:00.000Z',
    ]);
  });

  it('gives up on a rule that never ends, and on something else than a calendar', async () => {
    const endless = event(
      'Never',
      'DTSTART:20260201T100000Z',
      'RRULE:FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30',
    );
    await expect(read([endless], 1500)).rejects.toThrow('too long');
    await expect(
      readIcal({ text: 'BEGIN:VCALENDAR\nnonsense', from: new Date(), to: new Date() }),
    ).rejects.toThrow();
  });
});
