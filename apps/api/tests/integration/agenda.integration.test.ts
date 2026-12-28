import type { AgendaDto, AgendaItemContextDto, PermissionRoleDto } from '@ga-app/shared';
import { createGaEventRow, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { dayFromNow, publishProposal, submitProposal } from '../setup/proposals.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createStandardTopic, createTopicContext } from '../setup/topics.js';

interface ErrorBody {
  error: { code: string };
}

describe('Agenda (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let chair: ApiClient;
  let nl: ApiClient;
  let it_: ApiClient;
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
    [chair, nl, it_] = (await Promise.all(
      ['admin', 'delegate_nl', 'delegate_it'].map((id) => apiAs(bundle, id)),
    )) as [ApiClient, ApiClient, ApiClient];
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
  const ask = (client: ApiClient, body: object = { kind: 'QUESTION', title: 'A question' }) =>
    client<AgendaDto & ErrorBody>('POST', `${path}/speakers`, body);
  const names = (agenda: AgendaDto) => agenda.waiting.map((speaker) => speaker.name);

  it('stays hidden from members until it is published', async () => {
    await setCurrent(await addItem('Opening'));
    expect(await get(nl)).toMatchObject({ isPublished: false, items: [], currentItemId: null });
    expect((await ask(nl)).body.error.code).toBe('NO_CURRENT_ITEM');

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
    const save = async (time: object) => {
      const item = { title: 'Report', ...time };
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

  it('lets the chair and whoever submitted the proposal write the context of an item', async () => {
    await expectOk(chair('PUT', `/events/${eventId}`, { name: 'GA', startsOn: dayFromNow(90) }));
    const { roles } = await expectOk(
      chair<{ roles: PermissionRoleDto[] }>('GET', '/permission-roles'),
    );
    const role = roles.find((entry) => entry.id === 'role-proposers');
    await expectOk(
      chair('PUT', '/permission-roles/role-proposers', {
        name: role?.name,
        permissions: role?.permissions,
        members: ['delegate_nl'],
      }),
    );
    const proposal = await publishProposal(chair, await submitProposal(nl, { eventId }));
    const about = await addItem('Change of the Statutes', { proposalId: proposal.id });
    const other = await addItem('Budget');
    const context = (id: string) => `/agenda/items/${id}/context`;
    const write = (client: ApiClient, id: string, content = '<p>Hello</p>', previous = '') =>
      client<AgendaItemContextDto & ErrorBody>('PUT', context(id), { content, previous });

    // Nobody but the chair knows about an agenda that is not published
    expect((await nl('GET', context(about))).status).toBe(404);
    expect((await write(nl, about)).status).toBe(404);
    await publish();

    const saved = await expectOk(
      write(
        nl,
        about,
        '<p>See <a href="https://example.org/budget">this</a></p><script>alert(1)</script>',
      ),
    );
    expect(saved.content).toContain('href="https://example.org/budget"');
    expect(saved.content).not.toContain('script');
    expect(await expectOk(it_<AgendaItemContextDto>('GET', context(about)))).toEqual(saved);

    expect((await write(nl, other)).status).toBe(403);
    expect((await write(it_, about)).status).toBe(403);
    await expectOk(write(chair, other));

    const flags = ({ items }: AgendaDto) =>
      items.map((item) => [item.hasContext, item.canEditContext]);
    expect(flags(await get(nl))).toEqual([
      [true, true],
      [true, false],
    ]);
    expect(flags(await get(it_))).toEqual([
      [true, false],
      [true, false],
    ]);
    // The chair still had the empty text open, and must not wipe what is there now
    const late = await write(chair, about, '<p>Late</p>');
    expect(late.body.error.code).toBe('CONTEXT_CHANGED');
    expect(await expectOk(it_<AgendaItemContextDto>('GET', context(about)))).toEqual(saved);

    // After the decision it is up to the chair
    await expectOk(chair('PUT', `/proposals/${proposal.id}/decision`, { outcome: 'REJECTED' }));
    expect((await write(nl, about, '<p>But</p>', saved.content)).status).toBe(403);
    // Changing the item itself keeps the context
    await expectOk(chair('PUT', `/agenda/items/${other}`, { title: 'The budget' }));
    expect((await get(chair)).items.every((item) => item.hasContext)).toBe(true);
  });

  it('gives the floor in the order of asking, after those who were named', async () => {
    await publish();
    await setCurrent(await addItem('Budget'));
    await expectOk(ask(nl));
    await expectOk(ask(chair, { name: 'Guest' }));
    await expectOk(ask(it_, { type: 'RESPONSE' }));
    await expectOk(ask(chair, { name: 'Board member', type: 'RESPONSE' }));

    const agenda = await get(nl);
    const [first, second] = agenda.waiting;
    expect(agenda.waiting.map((speaker) => speaker.type)).toEqual([
      'RESPONSE',
      'RESPONSE',
      'SPEAK',
      'SPEAK',
    ]);
    expect(agenda.waiting.map((speaker) => speaker.isOwn)).toEqual([false, false, true, false]);
    expect(names(agenda)[3]).toBe('Guest');

    await expectOk(chair('POST', `${path}/speakers/${first?.id}/call`));
    const next = await expectOk(chair<AgendaDto>('POST', `${path}/speakers/${second?.id}/call`));
    expect(next.speaking?.id).toBe(second?.id);
    expect(next.waiting).toHaveLength(2);

    const ended = await expectOk(chair<AgendaDto>('POST', `${path}/speakers/finish`));
    expect(ended.speaking).toBeNull();
    const again = await chair<ErrorBody>('POST', `${path}/speakers/${first?.id}/call`);
    expect(again.body.error.code).toBe('SPEAKER_NOT_FOUND');
  });

  it('shows everybody what somebody wants to speak about, and asks for the kind and a title first', async () => {
    await publish();
    await setCurrent(await addItem('Budget'));
    for (const body of [
      {},
      { kind: 'COMMENT', title: '  ' },
      { title: 'No kind' },
      { kind: 'SPEECH', title: 'Unknown kind' },
    ]) {
      expect((await ask(nl, body)).status).toBe(400);
    }
    const subject = {
      kind: 'DISCUSSION',
      title: 'Travel costs',
      context: 'Is the amount\nstill enough?',
    };
    await expectOk(ask(nl, subject));
    await expectOk(ask(it_, { type: 'RESPONSE' }));

    const { waiting } = await get(it_);
    expect(waiting).toMatchObject([{ kind: null, title: '', context: '' }, subject]);
    const { speaking } = await expectOk(
      chair<AgendaDto>('POST', `${path}/speakers/${waiting[1]?.id}/call`),
    );
    expect(speaking).toMatchObject(subject);
  });

  it('refuses a question that was written for the item before', async () => {
    await publish();
    const itemId = await addItem('Budget');
    await setCurrent(itemId);
    await expectOk(ask(it_, { itemId, kind: 'QUESTION', title: 'In time' }));
    await setCurrent(await addItem('Elections'));
    const late = await ask(nl, { itemId, kind: 'QUESTION', title: 'Too late' });
    expect(late.body.error.code).toBe('ITEM_FINISHED');
    expect((await get(nl)).waiting).toEqual([]);
  });

  it('takes several questions of one person, each with its own place', async () => {
    await publish();
    await setCurrent(await addItem('Budget'));
    const question = (title: string) => ({ kind: 'QUESTION', title });
    await expectOk(ask(nl, question('First')));
    await expectOk(ask(it_, question('From somebody else')));
    await expectOk(ask(nl, question('Second')));
    await expectOk(ask(nl, question('Third')));
    const titles = (agenda: AgendaDto) => agenda.waiting.map((speaker) => speaker.title);
    const { waiting } = await get(nl);
    expect(titles(await get(nl))).toEqual(['First', 'From somebody else', 'Second', 'Third']);

    // Taking one back or getting the floor leaves the others where they are.
    await expectOk(nl('DELETE', `${path}/speakers/${waiting[2]?.id}`));
    await expectOk(chair('POST', `${path}/speakers/${waiting[0]?.id}/call`));
    const after = await get(nl);
    expect(titles(after)).toEqual(['From somebody else', 'Third']);
    expect(after.speaking?.title).toBe('First');
  });

  it('refuses the same question twice, and more than ten of one person', async () => {
    await publish();
    await setCurrent(await addItem('Budget'));
    const question = (title: string) => ask(nl, { kind: 'QUESTION', title });
    const twice = await Promise.all([question('Same'), question('Same')]);
    expect(twice.map((answer) => answer.status).sort()).toEqual([200, 409]);
    // Covered questions stay on every screen, so they count too.
    const id = (await get(nl)).waiting[0]?.id;
    await expectOk(nl('POST', `${path}/speakers/${id}/covered`, { coveredBy: 'Somebody' }));
    for (let count = 2; count <= 10; count++) await expectOk(question(`Question ${count}`));
    expect((await question('One too many')).body.error.code).toBe('TOO_MANY_REQUESTS_WAITING');
    // Somebody who is named may still respond.
    await expectOk(ask(nl, { type: 'RESPONSE' }));
    await expectOk(ask(it_));
  });

  it('takes one response of a person, also after several taps at the same time', async () => {
    await publish();
    await setCurrent(await addItem('Budget'));
    const answers = await Promise.all([1, 2, 3].map(() => ask(nl, { type: 'RESPONSE' })));
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409, 409]);
    expect((await get(nl)).waiting).toHaveLength(1);
  });

  it('takes only responses on a closed list', async () => {
    await publish();
    await setCurrent(await addItem('Budget'));
    await expectOk(chair('PUT', path, { isListOpen: false }));
    expect((await ask(nl)).body.error.code).toBe('SPEAKERS_LIST_CLOSED');
    await expectOk(ask(nl, { type: 'RESPONSE' }));
    await expectOk(ask(chair, { name: 'Forgotten hand' }));

    // The next item starts with a new, open list.
    const next = await setCurrent(await addItem('Elections'));
    expect(next).toMatchObject({ isListOpen: true, waiting: [], speaking: null });
  });

  it('lets members take back only their own request, and add nobody else', async () => {
    await publish();
    await setCurrent(await addItem('Budget'));
    const own = (await expectOk(ask(nl))).waiting[0]?.id;
    expect((await it_('DELETE', `${path}/speakers/${own}`)).status).toBe(403);
    expect((await ask(it_, { name: 'A friend' })).status).toBe(403);
    expect((await expectOk(nl<AgendaDto>('DELETE', `${path}/speakers/${own}`))).waiting).toEqual(
      [],
    );
  });

  it('lets the chair and whoever asked it mark a question as covered, and says by whom', async () => {
    await publish();
    await setCurrent(await addItem('Budget'));
    const question = (title: string) => ({ kind: 'QUESTION', title });
    await expectOk(ask(nl, question('Travel costs')));
    await expectOk(ask(nl, question('Venue')));
    await expectOk(ask(nl, { kind: 'COMMENT', title: 'Well done' }));
    const [travel, venue, comment] = (await get(nl)).waiting;
    const cover = (client: ApiClient, id: string | undefined, coveredBy = 'The Treasurer') =>
      client<AgendaDto & ErrorBody>('POST', `${path}/speakers/${id}/covered`, { coveredBy });

    expect((await cover(it_, travel?.id)).status).toBe(403);
    expect((await cover(nl, travel?.id, '  ')).status).toBe(400);
    expect((await cover(nl, comment?.id)).body.error.code).toBe('NOT_A_QUESTION');
    await expectOk(cover(nl, travel?.id));
    await expectOk(cover(chair, venue?.id, 'Ruben from Spain'));
    expect((await cover(chair, venue?.id)).body.error.code).toBe('SPEAKER_NOT_FOUND');

    const agenda = await get(it_);
    expect(agenda.waiting.map((speaker) => speaker.title)).toEqual(['Well done']);
    expect(agenda.covered).toMatchObject([
      { title: 'Travel costs', coveredBy: 'The Treasurer', calledAt: null },
      { title: 'Venue', coveredBy: 'Ruben from Spain', calledAt: null },
    ]);
    // It turned out not to be covered after all.
    await expectOk(ask(nl, question('Travel costs')));
  });

  it('lets only the chair reject a question, with a reason that only the chair and the asker see', async () => {
    await publish();
    await setCurrent(await addItem('Budget'));
    const id = (await expectOk(ask(nl))).waiting[0]?.id;
    const reject = (client: ApiClient, reason: string) =>
      client<AgendaDto & ErrorBody>('POST', `${path}/speakers/${id}/reject`, { reason });

    expect((await reject(nl, 'I say so')).status).toBe(403);
    expect((await reject(chair, ' ')).status).toBe(400);
    // Without this, the chair could still take it off the list without a reason.
    const removed = await chair<ErrorBody>('DELETE', `${path}/speakers/${id}`);
    expect(removed.body.error.code).toBe('REASON_NEEDED');
    // Calling it covered does not keep a question out of reach of the chair.
    await expectOk(nl('POST', `${path}/speakers/${id}/covered`, { coveredBy: 'Nobody' }));
    await expectOk(reject(chair, 'Not about the budget'));

    for (const client of [chair, nl]) {
      expect(await get(client)).toMatchObject({
        waiting: [],
        covered: [],
        rejected: [{ title: 'A question', rejectionReason: 'Not about the budget' }],
      });
    }
    const others = await get(it_);
    expect(others.rejected).toEqual([]);
    expect(JSON.stringify(others)).not.toContain('Not about the budget');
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

    const moved = await expectOk(chair<AgendaDto>('PUT', `${path}/order`, { itemIds: [c, a, b] }));
    expect(moved.items.map((item) => item.title)).toEqual(['C', 'A', 'B']);
    const outdated = await chair<ErrorBody>('PUT', `${path}/order`, { itemIds: [a, b] });
    expect(outdated.body.error.code).toBe('AGENDA_CHANGED');

    // Deleting the current item is a break, not an error.
    await expectOk(chair('DELETE', `/agenda/items/${a}`));
    expect((await get(chair)).currentItemId).toBeNull();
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
