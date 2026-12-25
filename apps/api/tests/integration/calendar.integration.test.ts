import type {
  CalendarEntryDto,
  CalendarItemsDto,
  GaEventDto,
  OpportunityDto,
  SaveCalendarEntryPayload,
} from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { InMemoryJobQueue } from '../../src/core/jobs/queue.js';
import { sendDueReminders } from '../../src/features/calendar/notifications.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createStandardTopic, createTopicContext } from '../setup/topics.js';
import { createVote, inMinutes } from '../setup/voting.js';

describe('Calendar (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let nl: ApiClient;

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    bundle = await createTestAppBundle(dbUrl);
  });

  afterAll(async () => {
    await bundle.cleanup();
  });

  beforeEach(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
    [admin, nl] = await Promise.all([apiAs(bundle, 'admin'), apiAs(bundle, 'delegate_nl')]);
    emails().length = 0;
  });

  const emails = () => (bundle.deps.jobs as InMemoryJobQueue).emailJobs;
  const ENTRY = { name: 'Registration', startsAt: '2027-03-10T10:00:00Z' };
  const createEntry = (payload: Partial<SaveCalendarEntryPayload> = {}) =>
    expectOk(admin<CalendarEntryDto>('POST', '/calendar', { ...ENTRY, ...payload }));
  const createOpportunity = (payload: object = {}) =>
    expectOk(
      admin<OpportunityDto>('POST', '/opportunities', {
        name: 'Treasurer',
        contactEmail: 'team@esn.test',
        publishedSince: '2026-01-01T00:00:00Z',
        ...payload,
      }),
    );
  const itemsOf = async (client: ApiClient, from: string, to: string) =>
    (
      await expectOk(
        client<CalendarItemsDto>('GET', `/calendar?from=${from}T00:00:00Z&to=${to}T00:00:00Z`),
      )
    ).items;
  const namesOf = async (from: string, to: string) =>
    (await itemsOf(nl, from, to)).map(({ name }) => name);

  it('finds everything that touches the period, also what started before it', async () => {
    await createEntry({
      name: 'Assembly',
      startsAt: ENTRY.startsAt,
      endsAt: '2027-03-14T10:00:00Z',
    });
    await createEntry({ name: 'Before', startsAt: '2027-03-11T23:00:00Z' });
    await createEntry({ name: 'Inside', startsAt: '2027-03-12T09:00:00Z' });
    await createEntry({ name: 'After', startsAt: '2027-03-13T00:00:00Z' });
    expect(await namesOf('2027-03-12', '2027-03-13')).toEqual(['Assembly', 'Inside']);
    expect(
      (await nl('GET', '/calendar?from=2027-01-01T00:00:00Z&to=2030-01-01T00:00:00Z')).status,
    ).toBe(400);
  });

  it('keeps whole days as days, cleans the text and refuses an end before the start', async () => {
    const entry = await createEntry({
      isAllDay: true,
      startsAt: '2027-03-10T17:45:00Z',
      endsAt: '2027-03-12T08:00:00Z',
      description: '<p>Bring a flag</p><script>alert(1)</script>',
    });
    expect(entry).toMatchObject({
      startsAt: '2027-03-10T00:00:00.000Z',
      endsAt: '2027-03-12T00:00:00.000Z',
      description: '<p>Bring a flag</p>',
    });
    const path = `/calendar/${entry.id}`;
    const wrong = { ...ENTRY, endsAt: '2027-03-09T00:00:00Z' };
    expect((await admin('PUT', path, wrong)).status).toBe(400);
    // A mistake in the past can still be corrected
    const past = await admin<CalendarEntryDto>('PUT', path, {
      ...ENTRY,
      startsAt: '2025-01-01T10:00:00Z',
    });
    expect(past.status).toBe(200);
    expect((await admin('DELETE', path)).status).toBe(204);
    expect((await nl('GET', path)).status).toBe(404);
  });

  it('links entries to things in the app, and hides links that people cannot open', async () => {
    const open = await createOpportunity();
    const draft = await createOpportunity({ name: 'Secret position', publishedSince: null });
    const links = [draft, open].map(({ id }) => ({ type: 'OPPORTUNITY' as const, id }));
    const { id } = await createEntry({ links });

    const seenBy = async (client: ApiClient) =>
      (await expectOk(client<CalendarEntryDto>('GET', `/calendar/${id}`))).links.map((l) => l.name);
    expect(await seenBy(admin)).toEqual(['Secret position', 'Treasurer']);
    expect(await seenBy(nl)).toEqual(['Treasurer']);

    const linked = await expectOk(
      nl<CalendarItemsDto>('GET', `/calendar/linked?type=OPPORTUNITY&id=${open.id}`),
    );
    expect(linked.items.map((item) => item.id)).toEqual([id]);

    const missing = { ...ENTRY, links: [{ type: 'TOPIC', id: 'nothing' }] };
    expect((await admin('POST', '/calendar', missing)).status).toBe(400);
    await admin('DELETE', `/opportunities/${open.id}`);
    expect(await seenBy(nl)).toEqual([]);
  });

  it('adds what the app already knows, without drafts, archived things and hidden modules', async () => {
    const event = await expectOk(admin<GaEventDto>('POST', '/events', { name: 'GA Spring' }));
    await expectOk(
      admin('PUT', `/events/${event.id}`, { name: 'GA Spring', startsOn: '2027-05-15' }),
    );
    const willCloseAt = '2027-04-20T21:59:00Z';
    await createOpportunity({ name: 'Auditor', willCloseAt });
    await createOpportunity({ name: 'Treasurer', willCloseAt });
    await createOpportunity({ name: 'Draft', willCloseAt, publishedSince: null });

    const summary = async () =>
      (await itemsOf(nl, '2027-03-01', '2027-06-01')).map((item) => [
        item.source,
        item.startsAt.slice(0, 10),
        item.links.length,
      ]);
    expect(await summary()).toEqual([
      ['PROPOSALS_BOARD', '2027-03-15', 0],
      ['PROPOSALS_GENERAL', '2027-04-14', 0],
      ['OPPORTUNITY', '2027-04-20', 2],
      ['PROPOSALS_AMENDMENT', '2027-04-29', 0],
      ['ASSEMBLY', '2027-05-15', 0],
    ]);
    await bundle.prismaHandle.prisma.appConfiguration.update({
      where: { id: 1 },
      data: { hideProposals: true, hideOpportunities: true },
    });
    expect(await summary()).toEqual([['ASSEMBLY', '2027-05-15', 0]]);
  });

  it('shows when questions and applications open and close, but not for a draft', async () => {
    const context = await createTopicContext(admin);
    const plan = { willOpenAt: '2027-04-10T08:00:00Z', willCloseAt: '2027-04-20T21:59:00Z' };
    await createStandardTopic(admin, context, plan);
    await createStandardTopic(admin, context, { ...plan, publishedSince: null });
    await createOpportunity(plan);
    const items = await itemsOf(nl, '2027-04-01', '2027-05-01');
    expect(items.map(({ source, type, links }) => [source, type, links.length])).toEqual([
      ['OPPORTUNITY_OPENS', 'EVENT', 1],
      ['TOPIC_OPENS', 'EVENT', 1],
      ['OPPORTUNITY', 'DEADLINE', 1],
      ['TOPIC', 'DEADLINE', 1],
    ]);
  });

  it('shows when a vote opens by itself, but not for a draft', async () => {
    const vote = await createVote(admin, { start: false });
    const plan = { startsAt: '2027-04-10T08:00:00Z', endsAt: '2027-04-10T09:00:00Z' };
    await expectOk(admin('PUT', `/voting-sessions/${vote.id}/plan`, plan));
    const seen = async () =>
      (await itemsOf(nl, '2027-04-01', '2027-05-01')).map((item) => [
        item.source,
        item.links[0]?.id,
      ]);
    expect(await seen()).toEqual([['VOTE_OPENS', vote.id]]);
    await expectOk(admin('PUT', `/voting-sessions/${vote.id}`, { publishedSince: null }));
    expect(await seen()).toEqual([]);
  });

  it('sends a reminder once, with a link to the entry', async () => {
    const { id } = await createEntry({ isAllDay: true, notifyScheduledAt: inMinutes(5) });
    await sendDueReminders(bundle.deps);
    expect(emails()).toHaveLength(0);

    const later = new Date(inMinutes(6));
    await Promise.all([sendDueReminders(bundle.deps, later), sendDueReminders(bundle.deps, later)]);
    const toAdmin = emails().filter(({ to }) => to.startsWith('admin'));
    expect(toAdmin).toHaveLength(1);
    expect(toAdmin[0]?.templateKey).toBe('notify-upcoming-deadline');
    expect(toAdmin[0]?.variables).toMatchObject({ detail: 'Wednesday, 10 March 2027' });
    expect(toAdmin[0]?.variables?.url).toMatch(new RegExp(`/calendar/${id}$`));
  });
});
