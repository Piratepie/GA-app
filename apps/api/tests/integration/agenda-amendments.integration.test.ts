import type {
  AgendaAmendmentListDto,
  AgendaChangesDto,
  AgendaDto,
  NotificationListDto,
} from '@ga-app/shared';
import { createGaEventRow, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { createOrganisations } from '../setup/delegations.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

type Answer = AgendaAmendmentListDto & { error: { code: string } };

describe('Procedural questions on the agenda', () => {
  let bundle: TestAppBundle;
  let chair: ApiClient;
  /** On the national board of the Netherlands. */
  let board: ApiClient;
  /** From a section, so without a right to propose. */
  let member: ApiClient;
  let eventId: string;
  let itemId: string;
  let path: string;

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
    [chair, board, member] = (await Promise.all(
      ['admin', 'scrutineer', 'delegate_nl'].map((id) => apiAs(bundle, id)),
    )) as [ApiClient, ApiClient, ApiClient];
    await bundle.prismaHandle.prisma.permissionRole.create({
      data: {
        name: 'Boards under test',
        permissions: ['delegations.submit'],
        members: { create: { userId: 'scrutineer' } },
      },
    });
    eventId = (await createGaEventRow(pool, { name: 'GA' })).id;
    path = `/agenda/${eventId}`;
    const { items } = await expectOk(
      chair<AgendaDto>('POST', `${path}/items`, { title: 'Budget' }),
    );
    itemId = items[0]?.id ?? '';
  });

  const publish = (stage: string) => expectOk(chair('POST', `${path}/publications`, { stage }));
  const list = (client: ApiClient) =>
    expectOk(client<AgendaAmendmentListDto>('GET', `${path}/amendments`));
  const propose = (client: ApiClient, about: string | null = itemId) =>
    client<Answer>('POST', `${path}/amendments`, { itemId: about, text: 'More time' });
  const answer = async (id: string, body: object) => {
    const seen = (await list(chair)).amendments.find((amendment) => amendment.id === id);
    const previousAnsweredAt = seen?.answeredAt ?? null;
    return chair<Answer>('PUT', `${path}/amendments/${id}`, { previousAnsweredAt, ...body });
  };
  const news = async (client: ApiClient) =>
    (await expectOk(client<NotificationListDto>('GET', '/notifications'))).notifications.filter(
      ({ event }) => event.startsWith('agenda.amend'),
    );

  it('is always possible while people can see the agenda, about changing it or about an item', async () => {
    const code = async () => (await propose(board, null)).body.error.code;
    expect(await code()).toBe('AMENDMENTS_CLOSED');
    // Without sending it out, as the provisional one and as the final one
    await expectOk(chair('PUT', path, { isPublished: true }));
    await expectOk(propose(board));
    await publish('PROVISIONAL');
    await expectOk(answer((await list(board)).amendments[0]?.id ?? '', { status: 'ACCEPTED' }));
    await expectOk(propose(board));
    await publish('FINAL');
    await expectOk(propose(board, null));
    expect((await propose(board, 'gone')).body.error.code).toBe('AGENDA_ITEM_NOT_FOUND');
    expect(await list(member)).toMatchObject({
      canPropose: false,
      amendments: [{ itemTitle: 'Budget' }, { itemTitle: 'Budget' }, { itemTitle: null }],
    });

    await expectOk(chair('PUT', path, { isPublished: false }));
    expect(await list(board)).toEqual({
      canPropose: false,
      askInTopicIds: [],
      fromTopics: [],
      amendments: [],
    });
    expect(await code()).toBe('AMENDMENTS_CLOSED');
    expect((await list(chair)).amendments).toHaveLength(3);
  });

  it('closes when the event is archived', async () => {
    await publish('PROVISIONAL');
    await bundle.prismaHandle.prisma.gaEvent.update({
      where: { id: eventId },
      data: { archivedAt: new Date() },
    });
    expect((await list(board)).canPropose).toBe(false);
    expect((await propose(board)).body.error.code).toBe('AMENDMENTS_CLOSED');
  });

  it('keeps one person from filling the list', async () => {
    await publish('PROVISIONAL');
    const send = (text: string) =>
      board<Answer>('POST', `${path}/amendments`, { itemId: null, text });
    for (let count = 1; count <= 10; count += 1) await expectOk(send(`Number ${count}`));
    expect((await send('Number 10')).body.error.code).toBe('AMENDMENT_ALREADY_SENT');
    expect((await send('Number 11')).body.error.code).toBe('TOO_MANY_AMENDMENTS');
  });

  it('is for national boards, confirmed delegates and the teams, and not for banned people', async () => {
    const { prisma } = bundle.prismaHandle;
    await publish('PROVISIONAL');
    expect((await list(member)).canPropose).toBe(false);
    expect((await propose(member)).body.error.code).toBe('NO_RIGHT_TO_AMEND');
    await expectOk(propose(chair));

    const { NL } = await createOrganisations(bundle, { NL: 'Netherlands' });
    await prisma.delegation.create({
      data: {
        eventId,
        organisationId: NL ?? '',
        status: 'CONFIRMED',
        delegates: { create: { userId: 'delegate_nl' } },
      },
    });
    await expectOk(propose(member));

    await prisma.user.update({ where: { id: 'scrutineer' }, data: { bannedAt: new Date() } });
    expect((await list(board)).canPropose).toBe(false);
    expect((await propose(board)).status).toBe(403);
  });

  it('is possible during the assembly for whoever may ask procedural questions', async () => {
    const { prisma } = bundle.prismaHandle;
    await publish('FINAL');
    await expectOk(chair('PUT', `${path}/current`, { itemId }));
    // The board could while the agenda was provisional. Now its delegates speak for it.
    expect((await list(board)).canPropose).toBe(false);
    expect((await propose(board)).body.error.code).toBe('NO_RIGHT_TO_AMEND');
    await prisma.permissionRole.create({
      data: {
        name: 'May propose',
        permissions: ['agenda.propose'],
        members: { create: { userId: 'delegate_nl' } },
      },
    });
    expect((await list(member)).canPropose).toBe(true);
    await expectOk(propose(member));
    // A break is still the assembly
    await expectOk(chair('PUT', `${path}/current`, { itemId: null }));
    await expectOk(propose(member, null));
    expect((await list(board)).canPropose).toBe(false);
  });

  it('lists what people asked in the topics too, and says which topics take a question', async () => {
    const { prisma } = bundle.prismaHandle;
    const category = await prisma.category.create({ data: { name: 'Finance', color: 'ESNcyan' } });
    const createTopic = async (name: string, publishedSince: Date | null) => {
      const { id } = await prisma.topic.create({
        data: { name, eventId, categoryId: category.id, publishedSince, closedAt: new Date() },
      });
      await expectOk(chair('POST', `${path}/items`, { title: name, topicId: id }));
      return id;
    };
    const topicId = await createTopic('Travel', new Date(0));
    const draftId = await createTopic('Secret', null);
    await expectOk(chair('PUT', path, { isPublished: true }));
    const ask = (id: string) =>
      expectOk(
        chair<{ id: string }>('POST', `/topics/${id}/posts`, {
          kind: 'QUESTION',
          summary: 'Can we vote?',
          isProcedural: true,
        }),
      );
    const { id } = await ask(topicId);
    expect(await list(member)).toMatchObject({
      askInTopicIds: [],
      fromTopics: [
        { id, topic: { name: 'Travel' }, summary: 'Can we vote?', completedAt: null, isOwn: false },
      ],
    });
    expect((await list(chair)).askInTopicIds).toEqual([topicId]);
    // A national board may only ask on the agenda
    expect(await list(board)).toMatchObject({ canPropose: true, askInTopicIds: [] });
    expect(draftId).not.toBe(topicId);

    await expectOk(chair('POST', `/topics/${topicId}/posts/${id}/mark-complete`));
    expect((await list(member)).fromTopics[0]?.completedAt).not.toBeNull();
    // About an item whose topic is in the archive, people ask on the agenda again
    await expectOk(chair('POST', `/topics/${topicId}/archive`));
    expect((await list(chair)).askInTopicIds).toEqual([]);
    expect((await list(member)).fromTopics).toHaveLength(1);
  });

  it('keeps the agenda as it was before each change that the assembly accepted', async () => {
    const changes = async (client: ApiClient) =>
      (await expectOk(client<AgendaChangesDto>('GET', `${path}/changes`))).changes;
    const titles = (items: { title: string }[]) => items.map(({ title }) => title);
    const add = (title: string) => expectOk(chair('POST', `${path}/items`, { title }));
    const ask = async (text: string) => {
      const input = { itemId: null, text };
      const answered = await expectOk(chair<Answer>('POST', `${path}/amendments`, input));
      return answered.amendments.find((amendment) => amendment.text === text)?.id ?? '';
    };
    await expectOk(chair('PUT', path, { isPublished: true }));
    await expectOk(chair('PUT', `${path}/current`, { itemId }));

    const first = await ask('Add a break');
    expect(await changes(member)).toEqual([]);
    await expectOk(answer(first, { status: 'ACCEPTED' }));
    await add('Break');
    // What the assembly does not accept leaves no trace, also when the chair corrects the answer
    const rejected = await ask('Skip the budget');
    await expectOk(answer(rejected, { status: 'ACCEPTED' }));
    await expectOk(answer(rejected, { status: 'DECLINED', answer: 'Voted down' }));
    await expectOk(answer(await ask('Add a party'), { status: 'ACCEPTED' }));
    await add('Party');

    // A question about an item changes nothing on the agenda
    const about = (await expectOk(propose(chair))).amendments.at(-1)?.id ?? '';
    await expectOk(answer(about, { status: 'ACCEPTED' }));

    const all = await changes(member);
    expect(all.map(({ reason }) => reason)).toEqual(['Add a party', 'Add a break']);
    expect(all.map(({ before, after }) => [titles(before), titles(after)])).toEqual([
      [
        ['Budget', 'Break'],
        ['Budget', 'Break', 'Party'],
      ],
      [['Budget'], ['Budget', 'Break']],
    ]);

    // The history does not disappear with the question that led to it
    await bundle.prismaHandle.prisma.agendaAmendment.delete({ where: { id: first } });
    expect(await changes(member)).toHaveLength(2);
    await expectOk(chair('PUT', path, { isPublished: false }));
    expect(await changes(member)).toEqual([]);
  });

  it('tells the team about a new one and the author about the answer', async () => {
    await publish('PROVISIONAL');
    const { amendments } = await expectOk(propose(board));
    const id = amendments[0]?.id ?? '';
    const link = `/agenda?event=${eventId}&amendment=${id}`;
    expect(await news(chair)).toMatchObject([{ event: 'agenda.amended', path: link }]);
    expect(await news(member)).toEqual([]);

    expect((await answer(id, { status: 'DECLINED', answer: ' ' })).status).toBe(400);
    await expectOk(answer(id, { status: 'DECLINED', answer: 'There is no time' }));
    expect(await news(board)).toMatchObject([{ event: 'agenda.amendmentDeclined', path: link }]);
    // The reason is for everybody
    expect((await list(member)).amendments).toMatchObject([
      { status: 'DECLINED', answer: 'There is no time' },
    ]);

    // Another team member who still sees the amendment without that answer
    const late = await answer(id, { status: 'ACCEPTED', previousAnsweredAt: null });
    expect(late.body.error.code).toBe('AMENDMENT_CHANGED');

    // The team can come back to it, also when the item is gone and the final agenda is out
    await expectOk(chair('POST', `${path}/items`, { title: 'Closing' }));
    await expectOk(chair('DELETE', `/agenda/items/${itemId}`));
    await publish('FINAL');
    await expectOk(answer(id, { status: 'ACCEPTED' }));
    expect((await list(member)).amendments).toMatchObject([
      { itemTitle: 'Budget', status: 'ACCEPTED', answer: '' },
    ]);
    // Without the earlier "declined"
    expect(await news(board)).toMatchObject([{ event: 'agenda.amendmentAccepted' }]);
  });

  it('can be withdrawn by its author, until it has an answer', async () => {
    await publish('PROVISIONAL');
    const { amendments } = await expectOk(propose(board));
    const id = amendments[0]?.id ?? '';
    const withdraw = (client: ApiClient, of = id) =>
      client<Answer>('DELETE', `${path}/amendments/${of}`);
    expect((await withdraw(chair)).status).toBe(403);
    expect((await expectOk(withdraw(board))).amendments).toMatchObject([{ status: 'WITHDRAWN' }]);
    expect((await withdraw(board)).body.error.code).toBe('AMENDMENT_WITHDRAWN');
    // It stays on record for the team, and nobody can answer it any more.
    expect((await list(chair)).amendments).toMatchObject([{ id, status: 'WITHDRAWN' }]);
    expect((await list(member)).amendments).toEqual([]);
    expect((await answer(id, { status: 'ACCEPTED' })).body.error.code).toBe('AMENDMENT_WITHDRAWN');

    const again = (await expectOk(propose(board))).amendments.at(-1)?.id ?? '';
    await expectOk(answer(again, { status: 'ACCEPTED' }));
    expect((await withdraw(board, again)).body.error.code).toBe('AMENDMENT_ANSWERED');
  });
});
