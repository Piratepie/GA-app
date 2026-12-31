import type { AgendaDto, AgendaItemContextDto } from '@ga-app/shared';
import { createGaEventRow, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createStandardTopic, createTopicContext } from '../setup/topics.js';

interface ErrorBody {
  error: { code: string };
}

describe('Agenda (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let chair: ApiClient;
  let nl: ApiClient;
  let path: string;
  let eventId: string;

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    bundle = await createTestAppBundle(dbUrl);
  });

  afterAll(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await bundle.cleanup();
  });

  beforeEach(async () => {
    const { pool } = bundle.prismaHandle;
    await resetDatabase(pool);
    await seedBaseFixtures(pool);
    [chair, nl] = (await Promise.all(['admin', 'delegate_nl'].map((id) => apiAs(bundle, id)))) as [
      ApiClient,
      ApiClient,
    ];
    eventId = (await createGaEventRow(pool, { name: 'GA' })).id;
    path = `/agenda/${eventId}`;
  });

  const get = (client: ApiClient) =>
    expectOk(client<AgendaDto>('GET', `/agenda?eventId=${eventId}`));
  const addItem = async (title: string, extra: object = {}) => {
    const { items } = await expectOk(
      chair<AgendaDto>('POST', `${path}/items`, { title, ...extra }),
    );
    return items.at(-1)?.id ?? '';
  };
  const setCurrent = (itemId: string | null) =>
    expectOk(chair<AgendaDto>('PUT', `${path}/current`, { itemId }));
  const publish = () => expectOk(chair('PUT', path, { isPublished: true }));

  it('stays hidden from members until it is published', async () => {
    await setCurrent(await addItem('Opening'));
    expect(await get(nl)).toMatchObject({ isPublished: false, items: [], currentItemId: null });

    await publish();
    const agenda = await get(nl);
    expect(agenda.items.map((item) => item.title)).toEqual(['Opening']);
    expect(agenda.canManage).toBe(false);
  });

  it('remembers when each item really started and ended', async () => {
    const opening = await addItem('Opening');
    const budget = await addItem('Budget');
    await setCurrent(opening);
    const [first, second] = (await setCurrent(budget)).items;
    expect(first?.startedAt).not.toBeNull();
    expect(first?.doneAt).toBe(second?.startedAt);
    expect(second?.doneAt).toBeNull();

    // Taken up again: it starts over
    const again = (await setCurrent(opening)).items[0];
    expect(again?.doneAt).toBeNull();
    expect(Date.parse(again?.startedAt ?? '')).toBeGreaterThanOrEqual(
      Date.parse(second?.startedAt ?? ''),
    );
  });

  it('puts a new item where it belongs in an assembly of several days', async () => {
    const at = (day: number, hour: string) => ({ startsAt: `2027-05-0${day}T${hour}:00:00.000Z` });
    const friday = await addItem('Friday', at(1, '09'));
    await addItem('Saturday', at(2, '09'));
    await addItem('Friday lunch', at(1, '12'));
    await addItem('Second on Friday', { afterItemId: friday });
    await addItem('Last');
    await addItem('After something that was deleted', { afterItemId: 'gone' });
    expect((await get(chair)).items.map((item) => item.title)).toEqual([
      'Friday',
      'Second on Friday',
      'Friday lunch',
      'Saturday',
      'Last',
      'After something that was deleted',
    ]);
  });

  it('moves an item with another time only when the times would be out of order', async () => {
    const at = (day: number, hour: string) => ({ startsAt: `2027-05-0${day}T${hour}:00:00.000Z` });
    await addItem('Friday', at(1, '09'));
    const report = await addItem('Report', at(1, '11'));
    await addItem('Questions');
    await addItem('Saturday', at(2, '09'));
    let previous: object = { title: 'Report', ...at(1, '11') };
    const save = async (time: object) => {
      const item = { title: 'Report', ...time, previous };
      previous = { title: 'Report', ...time };
      const agenda = await expectOk(chair<AgendaDto>('PUT', `/agenda/items/${report}`, item));
      return agenda.items.map(({ title }) => title);
    };
    // A little later: what follows still follows
    const order = ['Friday', 'Report', 'Questions', 'Saturday'];
    expect(await save(at(1, '12'))).toEqual(order);
    expect(await save(at(2, '10'))).toEqual(['Friday', 'Questions', 'Saturday', 'Report']);
    expect(await save(at(1, '08'))).toEqual(['Report', 'Friday', 'Questions', 'Saturday']);
  });

  it('shows the live stream with the published agenda, and only takes a safe address', async () => {
    const streamUrl = 'https://youtu.be/aB3_-xyz789';
    expect((await expectOk(chair<AgendaDto>('PUT', path, { streamUrl }))).streamUrl).toBe(
      streamUrl,
    );
    expect((await get(nl)).streamUrl).toBeNull();
    await publish();
    expect((await get(nl)).streamUrl).toBe(streamUrl);

    for (const unsafe of ['javascript:alert(1)', 'http://example.org', 'youtube']) {
      expect((await chair('PUT', path, { streamUrl: unsafe })).status).toBe(400);
    }
    expect(
      (await expectOk(chair<AgendaDto>('PUT', path, { streamUrl: null }))).streamUrl,
    ).toBeNull();
  });

  it('lets only the chair write the explanation of an item, and everybody read it', async () => {
    const budget = await addItem('Budget');
    const context = `/agenda/items/${budget}/context`;
    const write = (client: ApiClient, content: string, previous = '') =>
      client<AgendaItemContextDto & ErrorBody>('PUT', context, { content, previous });

    // Nobody but the chair knows about an agenda that is not published
    expect((await nl('GET', context)).status).toBe(404);
    await publish();
    expect((await write(nl, '<p>Hello</p>')).status).toBe(403);

    const link = '<p>See <a href="https://example.org/budget">this</a></p>';
    const saved = await expectOk(write(chair, `${link}<script>alert(1)</script>`));
    expect(saved.content).toContain('href="https://example.org/budget"');
    expect(saved.content).not.toContain('script');
    expect(await expectOk(nl<AgendaItemContextDto>('GET', context))).toEqual(saved);

    // Another screen still had the empty text open, and must not wipe what is there now
    expect((await write(chair, '<p>Late</p>')).body.error.code).toBe('CONTEXT_CHANGED');
    // Changing the item itself keeps the text
    const change = { title: 'The budget', previous: { title: 'Budget' } };
    await expectOk(chair('PUT', `/agenda/items/${budget}`, change));
    expect((await get(chair)).items[0]?.hasContext).toBe(true);
  });

  it('puts changes of two people together, and stops one that would undo the other', async () => {
    const id = await addItem('Budget');
    const previous = { title: 'Budget' };
    const save = (input: object) =>
      chair<AgendaDto & ErrorBody>('PUT', `/agenda/items/${id}`, {
        ...previous,
        ...input,
        previous,
      });
    await expectOk(save({ minutes: 30 }));
    // Written on a screen that did not show the 30 minutes yet
    const both = (await expectOk(save({ title: 'Finances' }))).items[0];
    expect(both).toMatchObject({ title: 'Finances', minutes: 30 });
    expect((await save({ minutes: 45 })).body.error.code).toBe('AGENDA_ITEM_CHANGED');
    expect((await save({ minutes: 30 })).status).toBe(200);
    expect((await get(chair)).items[0]).toMatchObject({ title: 'Finances', minutes: 30 });
  });

  it('ticks off items, takes them up again, and keeps the order of the chair', async () => {
    const [a, b, c] = [await addItem('A'), await addItem('B'), await addItem('C')];
    await setCurrent(a);
    await setCurrent(b);
    const done = async () =>
      (await get(chair)).items.filter((item) => item.isDone).map((item) => item.id);
    expect(await done()).toEqual([a]);
    await setCurrent(a);
    expect(await done()).toEqual([b]);

    const moved = await expectOk(
      chair<AgendaDto>('PUT', `${path}/order`, { itemIds: [c, a, b], previous: [a, b, c] }),
    );
    expect(moved.items.map((item) => item.title)).toEqual(['C', 'A', 'B']);
    const outdated = await chair<ErrorBody>('PUT', `${path}/order`, {
      itemIds: [a, b, c],
      previous: [a, b, c],
    });
    expect(outdated.body.error.code).toBe('AGENDA_CHANGED');

    // What was discussed is on record; anything else can still go.
    const refused = await chair<ErrorBody>('DELETE', `/agenda/items/${a}`);
    expect(refused.body.error.code).toBe('AGENDA_ITEM_DISCUSSED');
    await expectOk(chair('DELETE', `/agenda/items/${c}`));
    expect((await get(chair)).currentItemId).toBe(a);
  });

  it('does not tell members the name of a topic that is still a draft', async () => {
    const { categoryId } = await createTopicContext(chair);
    const topic = await createStandardTopic(
      chair,
      { categoryId, eventId },
      { name: 'Secret plan', publishedSince: null },
    );
    await addItem('Plans', { topicId: topic.id });
    await publish();
    expect((await get(chair)).items[0]?.topic?.name).toBe('Secret plan');
    expect((await get(nl)).items[0]?.topic).toEqual({ id: topic.id, name: null });
  });

  it('refuses to delete an event with an agenda', async () => {
    await addItem('Opening');
    const refused = await chair<ErrorBody>('DELETE', `/events/${eventId}`);
    expect(refused.body.error.code).toBe('EVENT_IN_USE');
  });
});
