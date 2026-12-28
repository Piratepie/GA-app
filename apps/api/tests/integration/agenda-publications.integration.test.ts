import {
  type AgendaChangesDto,
  type AgendaDto,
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

    await expectOk(chair('PUT', `/agenda/items/${opening}`, { title: 'Welcome' }));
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

    await expectOk(chair('DELETE', `/agenda/items/${opening}`));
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
    await addItem('Opening');
    const remindWhenDueIn = async (days: number) => {
      await prisma.notification.deleteMany();
      await setFirstDay(daysBefore(dayFromNow(days), -30));
      await publications.remindTeam();
      return events(chair);
    };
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
