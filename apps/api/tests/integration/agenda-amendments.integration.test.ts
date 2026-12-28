import type { AgendaAmendmentListDto, AgendaDto, NotificationListDto } from '@ga-app/shared';
import { createGaEventRow, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { createOrganisations } from '../setup/delegations.js';
import { expectOk } from '../setup/expect-ok.js';
import { dayFromNow } from '../setup/proposals.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

type Answer = AgendaAmendmentListDto & { error: { code: string } };

describe('Amendments to the provisional agenda', () => {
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

  it('is open only for the provisional agenda', async () => {
    // It can be seen, but it was not sent out as the provisional one
    await expectOk(chair('PUT', path, { isPublished: true }));
    expect((await list(board)).canPropose).toBe(false);
    expect((await propose(board)).body.error.code).toBe('AMENDMENTS_CLOSED');

    await publish('PROVISIONAL');
    expect((await list(board)).canPropose).toBe(true);
    await expectOk(propose(board));
    await expectOk(propose(board, null));
    expect((await propose(board, 'gone')).body.error.code).toBe('AGENDA_ITEM_NOT_FOUND');

    await expectOk(chair('PUT', path, { isPublished: false }));
    expect(await list(board)).toEqual({ canPropose: false, amendments: [] });
    expect((await propose(board)).body.error.code).toBe('AMENDMENTS_CLOSED');
    expect((await list(chair)).amendments).toHaveLength(2);

    await publish('FINAL');
    expect((await propose(board)).body.error.code).toBe('AMENDMENTS_CLOSED');
    expect((await list(member)).amendments).toMatchObject([
      { itemTitle: 'Budget', text: 'More time', status: 'SUBMITTED', isOwn: false },
      { itemTitle: null },
    ]);
  });

  it('closes when the assembly begins or its event is archived', async () => {
    const { gaEvent } = bundle.prismaHandle.prisma;
    const set = (data: { startsOn?: Date; archivedAt?: Date }) =>
      gaEvent.update({ where: { id: eventId }, data });
    await publish('PROVISIONAL');
    await set({ startsOn: new Date(dayFromNow(1)) });
    await expectOk(propose(board));
    await set({ startsOn: new Date(dayFromNow(0)) });
    expect((await list(board)).canPropose).toBe(false);
    expect((await propose(board, null)).body.error.code).toBe('AMENDMENTS_CLOSED');
    await set({ startsOn: new Date(dayFromNow(1)), archivedAt: new Date() });
    expect((await list(board)).canPropose).toBe(false);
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

    await prisma.user.update({ where: { id: 'scrutineer' }, data: { isBanned: true } });
    expect((await list(board)).canPropose).toBe(false);
    expect((await propose(board)).status).toBe(403);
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
    expect((await expectOk(withdraw(board))).amendments).toEqual([]);
    expect((await withdraw(board)).body.error.code).toBe('AMENDMENT_NOT_FOUND');

    const again = (await expectOk(propose(board))).amendments[0]?.id ?? '';
    await expectOk(answer(again, { status: 'ACCEPTED' }));
    expect((await withdraw(board, again)).body.error.code).toBe('AMENDMENT_ANSWERED');
  });
});
