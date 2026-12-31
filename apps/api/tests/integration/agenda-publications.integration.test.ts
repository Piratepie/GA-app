import {
  type AgendaChangesDto,
  type AgendaDto,
  type AgendaImportPreviewDto,
  type AgendaStage,
  daysBefore,
  type NotificationListDto,
} from '@ga-app/shared';
import { createGaEventRow, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AgendaRepository } from '../../src/features/agenda/repository.js';
import { AgendaService } from '../../src/features/agenda/service.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { dayFromNow } from '../setup/proposals.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

interface ErrorBody {
  error: { code: string };
}

describe('Provisional and final agenda', () => {
  let bundle: TestAppBundle;
  let chair: ApiClient;
  let member: ApiClient;
  let eventId: string;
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
    chair = await apiAs(bundle, 'admin');
    member = await apiAs(bundle, 'delegate_nl');
    // Only people who have signed in get a notification.
    await bundle.prismaHandle.prisma.user.updateMany({ data: { lastLoginAt: new Date() } });
    eventId = (await createGaEventRow(pool, { name: 'GA' })).id;
    path = `/agenda/${eventId}`;
  });

  const setFirstDay = (day: string) =>
    bundle.prismaHandle.prisma.gaEvent.update({
      where: { id: eventId },
      data: { startsOn: new Date(day) },
    });
  const get = (client: ApiClient) =>
    expectOk(client<AgendaDto>('GET', `/agenda?eventId=${eventId}`));
  const versions = (client: ApiClient) =>
    expectOk(client<AgendaChangesDto>('GET', `${path}/changes`));
  const publish = (stage: AgendaStage) =>
    chair<AgendaDto & ErrorBody>('POST', `${path}/publications`, { stage });
  const addItem = async (title: string) => {
    const { items } = await expectOk(chair<AgendaDto>('POST', `${path}/items`, { title }));
    return items.at(-1)?.id ?? '';
  };
  const events = async (client: ApiClient) =>
    (await expectOk(client<NotificationListDto>('GET', '/notifications'))).notifications.map(
      ({ event }) => event,
    );

  it('keeps what was published, also after the item is changed or deleted', async () => {
    const opening = await addItem('Opening');
    const budget = await addItem('Budget');
    await expectOk(
      chair('PUT', `/agenda/items/${budget}/context`, {
        content: '<p>Read this</p>',
        previous: '',
      }),
    );
    expect((await get(member)).items).toEqual([]);

    await expectOk(publish('PROVISIONAL'));
    const agenda = await get(member);
    expect(agenda.items).toHaveLength(2);
    expect(agenda.publication?.stage).toBe('PROVISIONAL');
    expect(agenda.nextPublication).toBeNull();
    expect(await events(member)).toEqual(['agenda.provisional']);

    await expectOk(
      chair('PUT', `/agenda/items/${opening}`, {
        title: 'Welcome',
        previous: { title: 'Opening' },
      }),
    );
    await expectOk(chair('DELETE', `/agenda/items/${budget}`));
    await expectOk(publish('FINAL'));
    const { publications, now } = await versions(member);
    expect(publications.map(({ stage }) => stage)).toEqual(['FINAL', 'PROVISIONAL']);
    expect(publications[0]?.items.map(({ title }) => title)).toEqual(['Welcome']);
    expect(publications[1]?.items).toMatchObject([
      { id: opening, title: 'Opening' },
      { id: budget, title: 'Budget', context: '<p>Read this</p>' },
    ]);
    expect(now.map(({ title }) => title)).toEqual(['Welcome']);
    expect(await events(member)).toEqual(['agenda.final', 'agenda.provisional']);
  });

  it('INVARIANT: the agenda as it is now never depends on the copies from the past', async () => {
    await addItem('Opening');
    await expectOk(publish('FINAL'));
    const budget = await addItem('Budget');
    await expectOk(chair('PUT', `${path}/current`, { itemId: budget }));

    await bundle.prismaHandle.prisma.agendaVersion.deleteMany();
    const agenda = await get(member);
    expect(agenda.items.map(({ title }) => title)).toEqual(['Opening', 'Budget']);
    expect(agenda.currentItemId).toBe(budget);
    expect((await versions(member)).now.map(({ title }) => title)).toEqual(['Opening', 'Budget']);
  });

  it('is only there once the team creates it, and can go away until somebody has seen it', async () => {
    await setFirstDay(dayFromNow(37));
    expect(await get(chair)).toMatchObject({ exists: false, nextPublication: null });
    await expectOk(chair('PUT', path, { isPublished: false }));
    expect(await get(chair)).toMatchObject({ exists: true, isPublished: false });
    await addItem('Opening');
    expect(await get(member)).toMatchObject({ exists: true, items: [] });
    expect(await expectOk(chair<AgendaDto>('DELETE', path))).toMatchObject({
      exists: false,
      items: [],
    });

    await addItem('Opening');
    await expectOk(publish('FINAL'));
    for (const isPublished of [true, false]) {
      await expectOk(chair('PUT', path, { isPublished }));
      expect((await chair<ErrorBody>('DELETE', path)).body.error.code).toBe('AGENDA_IN_USE');
    }
  });

  const uploadFile = (action: string, csv: string) => {
    const form = new FormData();
    form.append('file', new File([csv], 'agenda.csv'));
    return chair<AgendaDto & AgendaImportPreviewDto & ErrorBody>('POST', `${path}/${action}`, form);
  };
  const titles = (items: { title: string }[]) => items.map(({ title }) => title);

  it('keeps every edit with who made it, for the team only, and goes back to one', async () => {
    const opening = await addItem('Opening');
    await addItem('Budget');
    await expectOk(chair('PUT', path, { isPublished: true }));
    // Edits that follow each other are one version
    const [edit, ...others] = (await versions(chair)).edits;
    expect(others).toEqual([]);
    expect(edit?.editor).toBeTruthy();
    expect(titles(edit?.items ?? [])).toEqual(['Opening', 'Budget']);
    expect((await versions(member)).edits).toEqual([]);

    // Another one, an hour later
    await bundle.prismaHandle.prisma.agendaVersion.updateMany({
      data: { validFrom: new Date(Date.now() - 60 * 60_000) },
    });
    await expectOk(chair<ErrorBody>('DELETE', `/agenda/items/${opening}`));
    expect((await versions(chair)).edits).toHaveLength(2);
    const restored = await expectOk(
      chair<AgendaDto>('POST', `${path}/versions/${edit?.id}/restore`),
    );
    expect(restored.items.map(({ id, title }) => [id, title])).toEqual([
      [opening, 'Opening'],
      [expect.any(String), 'Budget'],
    ]);
    // Going back is an edit as well, so that it can be undone.
    expect((await versions(chair)).edits).toHaveLength(3);
  });

  it('ticks an item off and takes that back', async () => {
    const opening = await addItem('Opening');
    const tick = (isDone: boolean) =>
      expectOk(chair<AgendaDto>('PUT', `/agenda/items/${opening}/done`, { isDone }));
    expect((await tick(true)).items[0]?.isDone).toBe(true);
    expect((await tick(false)).items[0]?.isDone).toBe(false);
    // The one that goes on is finished, and then the assembly has a break.
    await expectOk(chair('PUT', `${path}/current`, { itemId: opening }));
    expect(await tick(true)).toMatchObject({ currentItemId: null, items: [{ isDone: true }] });
  });

  it('imports its own export without a change, and shows first what another file changes', async () => {
    await expectOk(chair('PATCH', '/configurations', { timezone: 'Europe/Brussels' }));
    const add = (input: object) => expectOk(chair<AgendaDto>('POST', `${path}/items`, input));
    // The file has no seconds, and must not take them for another time.
    await add({ title: 'Opening', startsAt: '2027-05-01T07:00:20.000Z', minutes: 30 });
    await add({ title: 'Budget', minutes: 45, description: 'With the accounts' });
    const before = await get(chair);

    const exported = await bundle.app.request(`/api/v1${path}/export`, {
      headers: { cookie: chair.cookie ?? '' },
    });
    const form = new FormData();
    form.append('file', new File([Buffer.from(await exported.arrayBuffer())], 'agenda.xlsx'));
    await expectOk(chair('POST', `${path}/import`, form));
    expect((await get(chair)).items).toEqual(before.items);

    const csv = 'Day;Start;Minutes;Item\n01/05/2027;10:30;15;budget\n;;20;Coffee';
    const preview = await expectOk(uploadFile('import/preview', csv));
    expect(preview.items).toMatchObject([
      { id: before.items[1]?.id, startsAt: '2027-05-01T08:30:00.000Z', minutes: 15 },
      { title: 'Coffee', startsAt: null, minutes: 20 },
    ]);
    expect((await get(chair)).items).toEqual(before.items);
    await expectOk(uploadFile('import', csv));
    expect(titles((await get(chair)).items)).toEqual(['budget', 'Coffee']);
  });

  it('refuses a file with a mistake as a whole, and one without an item that was discussed', async () => {
    const opening = await addItem('Opening');
    await expectOk(chair('PUT', `${path}/current`, { itemId: opening }));
    const mistake = await uploadFile('import', 'Item,Start\nOpening,\nBudget,noon');
    expect(mistake.body.error).toMatchObject({
      code: 'INVALID_FILE',
      details: { rows: [expect.stringContaining('Row 3, Start')] },
    });
    expect((await uploadFile('import', 'Item\nBudget')).body.error.code).toBe(
      'AGENDA_ITEM_DISCUSSED',
    );
    const deleted = await chair<ErrorBody>('DELETE', `/agenda/items/${opening}`);
    expect(deleted.body.error.code).toBe('AGENDA_ITEM_DISCUSSED');
    expect(titles((await get(chair)).items)).toEqual(['Opening']);
  });

  it('can be published without a notification, and then also keeps a copy', async () => {
    await addItem('Opening');
    await expectOk(chair('POST', `${path}/publications`, { stage: 'FINAL', notify: false }));
    expect(await events(member)).toEqual([]);
    expect((await versions(member)).publications).toHaveLength(1);
  });

  it('refuses an empty agenda, and a provisional one after the final one', async () => {
    expect((await publish('PROVISIONAL')).body.error.code).toBe('AGENDA_EMPTY');
    expect((await get(chair)).isPublished).toBe(false);
    await addItem('Opening');
    // An organisation without a provisional agenda publishes the final one at once.
    await expectOk(publish('FINAL'));
    expect((await publish('PROVISIONAL')).body.error.code).toBe('FINAL_AGENDA_PUBLISHED');
    // A correction is always possible.
    await expectOk(publish('FINAL'));
    expect((await get(chair)).nextPublication).toBeNull();
  });

  it('hides the publications together with the agenda, and does not lose them with the event', async () => {
    const opening = await addItem('Opening');
    await expectOk(publish('PROVISIONAL'));
    await expectOk(chair('PUT', path, { isPublished: false }));
    expect((await get(member)).publication).toBeNull();
    expect((await versions(member)).publications).toEqual([]);
    expect((await get(chair)).publication?.stage).toBe('PROVISIONAL');

    await expectOk(chair<ErrorBody>('DELETE', `/agenda/items/${opening}`));
    const refused = await chair<ErrorBody>('DELETE', `/events/${eventId}`);
    expect(refused.body.error.code).toBe('EVENT_IN_USE');
  });

  it('tells only the team until when the next agenda can go out, and never blocks', async () => {
    await addItem('Opening');
    await setFirstDay(dayFromNow(20));
    expect((await get(chair)).nextPublication).toEqual({
      stage: 'PROVISIONAL',
      deadline: { day: dayFromNow(-10), status: 'PAST' },
      isProvisionalMissed: false,
    });
    await expectOk(publish('PROVISIONAL'));
    expect((await get(chair)).nextPublication).toEqual({
      stage: 'FINAL',
      deadline: { day: dayFromNow(13), status: 'FAR' },
      isProvisionalMissed: false,
    });

    await expectOk(chair('PATCH', '/configurations', { gaRules: { agendaFinalDays: 15 } }));
    expect((await get(chair)).nextPublication?.deadline).toEqual({
      day: dayFromNow(5),
      status: 'NEAR',
    });
    // The assembly goes on, and everybody can see the agenda.
    await setFirstDay(dayFromNow(0));
    expect((await get(chair)).nextPublication).toBeNull();
  });

  it('reminds the team a week and a day ahead, and nobody after it was published', async () => {
    const { prisma } = bundle.prismaHandle;
    const { publications } = new AgendaService(new AgendaRepository(prisma), bundle.deps);
    const remindWhenDueIn = async (days: number) => {
      await prisma.notification.deleteMany();
      await setFirstDay(daysBefore(dayFromNow(days), -30));
      await publications.remindTeam();
      return events(chair);
    };
    // Not every event has an agenda
    expect(await remindWhenDueIn(7)).toEqual([]);
    await addItem('Opening');
    expect(await remindWhenDueIn(7)).toEqual(['agenda.deadline']);
    expect(await events(member)).toEqual([]);
    expect(await remindWhenDueIn(4)).toEqual([]);
    expect(await remindWhenDueIn(1)).toEqual(['agenda.deadline']);

    // Without a provisional agenda, the team still hears about the final one: 7 days before.
    expect(await remindWhenDueIn(-16)).toEqual(['agenda.deadline']);

    await expectOk(publish('FINAL'));
    expect(await remindWhenDueIn(1)).toEqual([]);
  });
});
