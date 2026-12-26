import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type {
  CalendarEntryDto,
  CalendarItemsDto,
  GoogleCalendarDto,
  GoogleCalendarsDto,
} from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { GoogleCalendars } from '../../src/features/calendar/google-calendars.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

const SECRET = 'private-0123456789abcdef';
const PATH = `/calendar/ical/team%40group.calendar.google.com/${SECRET}/basic.ics`;
const INPUT = { name: 'GA team', address: `https://calendar.google.com${PATH}` };

const day = (offset: number) =>
  new Date(Date.now() + offset * 24 * 60 * 60_000).toISOString().slice(0, 10);
const compact = (date: string) => date.replaceAll('-', '');

describe('Linked Google Calendars (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let nl: ApiClient;
  let answer: { status: number; body: string; location?: string };
  const requests: string[] = [];
  const google = http.createServer((req, res) => {
    requests.push(req.url ?? '');
    res.writeHead(answer.status, answer.location ? { location: answer.location } : {});
    res.end(answer.body);
  });

  /** One event per name, with new times of download like Google sends them. */
  const publish = (events: Record<string, string[]>) => {
    answer = {
      status: 200,
      body: [
        'BEGIN:VCALENDAR',
        ...Object.entries(events).flatMap(([uid, lines]) => [
          'BEGIN:VEVENT',
          `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
          `UID:${uid}@google.com`,
          ...lines,
          'END:VEVENT',
        ]),
        'END:VCALENDAR',
      ].join('\r\n'),
    };
  };
  const wholeDay = (name: string, offset: number) => [
    `SUMMARY:${name}`,
    `DTSTART;VALUE=DATE:${compact(day(offset))}`,
    `DTEND;VALUE=DATE:${compact(day(offset + 1))}`,
  ];

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    await new Promise<void>((resolve) => google.listen(0, '127.0.0.1', resolve));
    const { port } = google.address() as AddressInfo;
    bundle = await createTestAppBundle(dbUrl, {
      GOOGLE_CALENDAR_URL: `http://127.0.0.1:${port}`,
    });
  });

  afterAll(async () => {
    await bundle.cleanup();
    google.close();
  });

  beforeEach(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
    [admin, nl] = await Promise.all([apiAs(bundle, 'admin'), apiAs(bundle, 'delegate_nl')]);
    requests.length = 0;
    publish({ visit: wholeDay('Visit the venue', 3) });
  });

  const link = () => expectOk(admin<GoogleCalendarDto>('POST', '/calendar/google', INPUT));
  const linked = async () =>
    (await expectOk(admin<GoogleCalendarsDto>('GET', '/calendar/google'))).calendars;
  const items = async () => {
    const period = `from=${day(-30)}T00:00:00Z&to=${day(60)}T00:00:00Z`;
    return (await expectOk(nl<CalendarItemsDto>('GET', `/calendar?${period}`))).items;
  };
  const names = async () => (await items()).map(({ name }) => name);
  const refreshAll = () => new GoogleCalendars(bundle.deps).refreshAll();

  it('shows the events to everybody, says where they come from, and does not let anybody change them', async () => {
    publish({
      visit: [
        ...wholeDay('Visit the venue', 3),
        'LOCATION:Brussels',
        'DESCRIPTION:Bring <b>boots</b><script>alert(1)</script><img src="https://x.test/a.png">',
        'ATTENDEE;CN=Paula:mailto:paula@esn.test',
      ],
    });
    await link();
    expect(requests).toEqual([PATH]);
    const [item] = await items();
    expect(item).toMatchObject({
      source: 'GOOGLE',
      type: 'EVENT',
      name: 'Visit the venue',
      calendarName: 'GA team',
      location: 'Brussels',
      startsAt: `${day(3)}T00:00:00.000Z`,
      isAllDay: true,
    });
    const path = `/calendar/${item?.id}`;
    const entry = await expectOk(nl<CalendarEntryDto>('GET', path));
    expect(entry.description).toBe('Bring <b>boots</b>');
    expect(JSON.stringify(entry)).not.toContain('paula');
    const change = { name: 'Other', startsAt: `${day(3)}T00:00:00Z` };
    expect((await admin('PUT', path, change)).status).toBe(404);
    expect((await admin('DELETE', path)).status).toBe(404);
  });

  it('never tells the address, also not in the activity log', async () => {
    const answers: unknown[] = [await link(), await linked()];
    answers.push((await admin('POST', '/calendar/google', INPUT)).body);
    answer = { status: 404, body: '' };
    await refreshAll();
    answers.push(await linked(), (await admin('GET', '/activity')).body);
    const log = await bundle.prismaHandle.prisma.activityLogEntry.findMany();
    answers.push(log);
    const said = JSON.stringify(answers, (_key, value) =>
      typeof value === 'bigint' ? String(value) : value,
    );
    expect(said).toContain('dashboard.googleCalendarLinked');
    expect(said).not.toContain(SECRET);
    expect(said).not.toContain('team%40group');
    expect((await nl('GET', '/calendar/google')).status).toBe(403);
  });

  it('follows changes, and keeps the address of an event the same', async () => {
    await link();
    const [before] = await items();
    publish({ visit: wholeDay('See the venue', 5), dinner: wholeDay('Dinner', 6) });
    await refreshAll();
    const after = await items();
    expect(after.map(({ name }) => name)).toEqual(['See the venue', 'Dinner']);
    expect(after[0]?.id).toBe(before?.id);
    publish({ dinner: wholeDay('Dinner', 6) });
    await Promise.all([refreshAll(), refreshAll()]);
    expect(await names()).toEqual(['Dinner']);
  });

  it('keeps what it has when Google does not answer, and says so to the team', async () => {
    const { id } = await link();
    const refresh = () =>
      expectOk(admin<GoogleCalendarDto>('POST', `/calendar/google/${id}/refresh`));
    const problems: [typeof answer, GoogleCalendarDto['problem']][] = [
      [{ status: 500, body: '' }, 'UNREACHABLE'],
      [{ status: 404, body: '' }, 'NOT_FOUND'],
      [{ status: 200, body: '<html>Sign in</html>' }, 'UNREADABLE'],
      [{ status: 200, body: `BEGIN:VCALENDAR${' '.repeat(6 * 1024 * 1024)}` }, 'UNREADABLE'],
      // Never follow: it could lead to an address inside the network of the server
      [{ status: 302, body: '', location: '/elsewhere' }, 'UNREACHABLE'],
    ];
    for (const [given, problem] of problems) {
      answer = given;
      expect(await refresh()).toMatchObject({ problem });
      expect(await names()).toEqual(['Visit the venue']);
    }
    expect(requests).not.toContain('/elsewhere');
    // The file is the same as before the problems, so nothing has to be read again
    publish({ visit: wholeDay('Visit the venue', 3) });
    expect(await refresh()).toMatchObject({ problem: null });
    expect(await names()).toEqual(['Visit the venue']);
  });

  it('forgets the events of a calendar that has been gone for two weeks', async () => {
    const { id } = await link();
    answer = { status: 404, body: '' };
    const failSince = async (offset: number) => {
      const refreshedAt = new Date(`${day(offset)}T00:00:00Z`);
      const { googleCalendar } = bundle.prismaHandle.prisma;
      await googleCalendar.update({ where: { id }, data: { refreshedAt } });
      await refreshAll();
    };
    await failSince(-12);
    expect(await names()).toEqual(['Visit the venue']);
    await failSince(-15);
    expect(await names()).toEqual([]);
    publish({ visit: wholeDay('Visit the venue', 3) });
    await refreshAll();
    expect(await names()).toEqual(['Visit the venue']);
  });

  it('refuses an address that is wrong, does not work or is linked already', async () => {
    const attempt = async (address: string) =>
      (await admin<{ error: { code: string } }>('POST', '/calendar/google', { ...INPUT, address }))
        .body.error.code;
    expect(await attempt('http://127.0.0.1:5432/')).toBe('NO_GOOGLE_CALENDAR');
    answer = { status: 404, body: '' };
    expect(await attempt(INPUT.address)).toBe('GOOGLE_CALENDAR_NOT_FOUND');
    expect(await linked()).toEqual([]);
    publish({});
    await link();
    expect(await attempt(INPUT.address)).toBe('GOOGLE_CALENDAR_LINKED');
  });

  it('gives all events of a calendar the label that the team chooses', async () => {
    const types = async () => (await items()).map(({ type }) => type);
    const { id, type } = await link();
    expect([type, ...(await types())]).toEqual(['EVENT', 'EVENT']);

    const path = `/calendar/google/${id}`;
    expect(await expectOk(admin('PUT', path, { type: 'DEADLINE' }))).toMatchObject({
      type: 'DEADLINE',
    });
    const logged = await bundle.prismaHandle.prisma.activityLogEntry.findFirstOrThrow({
      where: { action: 'dashboard.googleCalendarLabelled' },
    });
    expect(JSON.parse(logged.details ?? '')).toMatchObject({
      changes: [{ field: 'type', from: 'EVENT', to: 'DEADLINE' }],
    });
    publish({ visit: wholeDay('Visit the venue', 3), call: wholeDay('Call', 4) });
    await refreshAll();
    expect(await types()).toEqual(['DEADLINE', 'DEADLINE']);
    expect((await admin('PUT', path, { type: 'PARTY' })).status).toBe(400);
    expect((await admin('PUT', '/calendar/google/unknown', { type: 'TASK' })).status).toBe(404);

    await expectOk(admin('DELETE', path));
    await expectOk(admin('POST', '/calendar/google', { ...INPUT, type: 'TASK' }));
    expect(await types()).toEqual(['TASK', 'TASK']);
  });

  it('removes the events of a calendar that is not linked any more', async () => {
    const { id } = await link();
    await expectOk(admin('DELETE', `/calendar/google/${id}`));
    expect(await names()).toEqual([]);
    expect((await admin('DELETE', `/calendar/google/${id}`)).status).toBe(404);
  });

  it('does not contact Google from a practice GA', async () => {
    const practice = new GoogleCalendars({ ...bundle.deps, rehearsal: null });
    await expect(practice.link({ ...INPUT, type: 'EVENT' })).rejects.toMatchObject({
      code: 'NOT_IN_REHEARSAL',
    });
    expect(requests).toEqual([]);
  });
});
