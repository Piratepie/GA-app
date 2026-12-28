import type {
  CleanupResultDto,
  CommunicationDto,
  CommunicationsListDto,
  StatisticsDto,
  UsefulLinkDto,
  UserBadgeDto,
} from '@ga-app/shared';
import { SMALL_GROUPS } from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { InMemoryJobQueue } from '../../src/core/jobs/queue.js';
import { sendDueNotifications } from '../../src/features/dashboard/notifications.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createTopicContext } from '../setup/topics.js';
import { inMinutes } from '../setup/voting.js';

const DAY_MS = 24 * 60 * 60_000;

describe('Dashboard, badges and statistics (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let manager: ApiClient;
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
    [admin, manager, nl] = await Promise.all([
      apiAs(bundle, 'admin'),
      apiAs(bundle, 'dashboard_mgr'),
      apiAs(bundle, 'delegate_nl'),
    ]);
    emails().length = 0;
  });

  const emails = () => (bundle.deps.jobs as InMemoryJobQueue).emailJobs;
  const createCommunication = (payload: object = {}) =>
    expectOk(
      manager<CommunicationDto>('POST', '/communications', {
        name: 'Update',
        brief: 'In short',
        content: '<p>Text</p>',
        date: '2025-03-01T10:00:00Z',
        ...payload,
      }),
    );

  it('sends a planned notification once, and only to people who want e-mail', async () => {
    await expectOk(nl('PUT', '/users/me/preferences', { emailNotificationsEnabled: false }));
    await createCommunication({ notifyScheduledAt: inMinutes(5) });

    await sendDueNotifications(bundle.deps);
    expect(emails()).toHaveLength(0);

    const later = new Date(inMinutes(6));
    await Promise.all([
      sendDueNotifications(bundle.deps, later),
      sendDueNotifications(bundle.deps, later),
    ]);
    const toManager = emails().filter(({ to }) => to.startsWith('dashboard'));
    expect(toManager.map(({ templateKey }) => templateKey)).toEqual(['notify-new-communication']);
    const { email } = await bundle.prismaHandle.prisma.user.findUniqueOrThrow({
      where: { id: 'delegate_nl' },
    });
    expect(emails().map(({ to }) => to)).not.toContain(email);
  });

  it('does not send a notification again after an ordinary edit, but does after a new plan', async () => {
    const plan = inMinutes(5);
    const { id } = await createCommunication({ notifyScheduledAt: plan });
    await sendDueNotifications(bundle.deps, new Date(inMinutes(6)));
    const sent = emails().length;
    expect(sent).toBeGreaterThan(0);

    const update = (notifyScheduledAt: string) =>
      expectOk(
        manager<CommunicationDto>('PUT', `/communications/${id}`, {
          name: 'Update',
          content: '<p>Text</p>',
          date: '2025-03-01T10:00:00Z',
          notifyScheduledAt,
        }),
      );
    // The first plan is still in the future here, so compare with a moment that has passed
    await update(inMinutes(-1));
    await sendDueNotifications(bundle.deps, new Date(inMinutes(6)));
    expect(emails()).toHaveLength(sent);

    await update(inMinutes(10));
    await sendDueNotifications(bundle.deps, new Date(inMinutes(11)));
    expect(emails()).toHaveLength(sent * 2);
  });

  it('keeps archived communications out of the list, but finds them by year', async () => {
    const { id } = await createCommunication();
    await expectOk(manager('POST', `/communications/${id}/archive`));
    const list = (query: string) => nl<CommunicationsListDto>('GET', `/communications${query}`);
    expect((await list('')).body).toMatchObject({ communications: [], years: [2025] });
    expect((await list('?year=2025')).body.communications.map((item) => item.id)).toEqual([id]);
    expect((await list('?year=2024')).body.communications).toEqual([]);
  });

  it('shows drafts and scheduled articles only to those who manage the news', async () => {
    const draft = await createCommunication({ name: 'Draft', isDraft: true });
    const scheduled = await createCommunication({ name: 'Later', date: inMinutes(60) });
    const names = async (client: ApiClient) =>
      (await client<CommunicationsListDto>('GET', '/communications')).body.communications.map(
        ({ name }) => name,
      );
    expect(await names(nl)).toEqual([]);
    expect(await names(manager)).toEqual(['Later', 'Draft']);
    expect((await nl<CommunicationsListDto>('GET', '/communications')).body.years).toEqual([]);
    for (const { id } of [draft, scheduled]) {
      expect((await nl('GET', `/communications/${id}`)).status).toBe(404);
      expect((await manager('GET', `/communications/${id}`)).status).toBe(200);
    }
    expect(scheduled.isScheduled).toBe(true);
  });

  it('does not send the e-mail before members can read the article', async () => {
    const plan = { notifyScheduledAt: inMinutes(5) };
    const { id } = await createCommunication({ ...plan, isDraft: true });
    await createCommunication({ ...plan, date: inMinutes(60) });
    await sendDueNotifications(bundle.deps, new Date(inMinutes(6)));
    expect(emails()).toHaveLength(0);

    await sendDueNotifications(bundle.deps, new Date(inMinutes(61)));
    const sent = emails().length;
    expect(sent).toBeGreaterThan(0);
    await expectOk(
      manager('PUT', `/communications/${id}`, {
        name: 'Ready',
        content: '<p>Text</p>',
        date: '2025-03-01T10:00:00Z',
        ...plan,
      }),
    );
    await sendDueNotifications(bundle.deps, new Date(inMinutes(62)));
    expect(emails()).toHaveLength(sent * 2);
  });

  it('puts pinned articles first, and searches titles and texts page by page', async () => {
    await createCommunication({
      name: 'Old but important',
      date: '2024-01-01T00:00:00Z',
      isPinned: true,
    });
    await createCommunication({ name: 'Venue', content: '<p>We chose Ljubljana</p>' });
    await createCommunication({ name: 'Newest', date: '2025-05-01T00:00:00Z' });
    const find = async (query: string) => {
      const { body } = await nl<CommunicationsListDto>('GET', `/communications${query}`);
      return { names: body.communications.map(({ name }) => name), total: body.total };
    };
    expect((await find('')).names).toEqual(['Old but important', 'Newest', 'Venue']);
    expect(await find('?pageSize=1&page=2')).toEqual({ names: ['Newest'], total: 3 });
    expect((await find('?search=ljubljana')).names).toEqual(['Venue']);
  });

  it('swaps links, also when both have the same position', async () => {
    const ids: string[] = [];
    for (const name of ['A', 'B', 'C']) {
      const link = await expectOk(
        manager<UsefulLinkDto>('POST', '/useful-links', { name, url: 'https://example.org' }),
      );
      ids.push(link.id);
    }
    await bundle.prismaHandle.prisma.usefulLink.updateMany({ data: { sortOrder: 1 } });
    const [a, b, c] = ids;
    const swapped = await expectOk(
      manager<{ links: UsefulLinkDto[] }>('POST', `/useful-links/${a}/swap-sort`, {
        otherLinkId: b,
      }),
    );
    expect(swapped.links.map((link) => link.id)).toEqual([b, a, c]);
  });

  it('marks a badge as seen only when its owner opens it', async () => {
    const path = '/badges/JOKER';
    expect((await admin('POST', `/users/delegate_nl${path}`)).status).toBe(201);
    const seen = async (client: ApiClient, user: string) =>
      (await expectOk(client<UserBadgeDto>('GET', `/users/${user}${path}`))).firstSeenAt;
    expect(await seen(admin, 'delegate_nl')).toBeNull();
    const first = await seen(nl, 'me');
    expect(first).not.toBeNull();
    await admin('POST', `/users/delegate_nl${path}`);
    expect(await seen(nl, 'me')).toBe(first);
  });

  it('counts every person once per interval and never overall more than once', async () => {
    await createCommunication();
    await Promise.all([nl('GET', '/communications'), nl('GET', '/communications')]);
    await admin('GET', '/communications');
    const now = Date.now();
    const query = new URLSearchParams({
      entityType: 'COMMUNICATIONS',
      since: new Date(now - DAY_MS).toISOString(),
      to: new Date(now).toISOString(),
      granularity: 'DAILY',
    });
    const { body } = await admin<StatisticsDto>('GET', `/statistics?${query}`);
    expect(body.totals.users).toBe(2);
    expect(body.timePoints).toHaveLength(2);
    // Two countries with one reader each are too small to name.
    expect(body.byCountry).toEqual({ [SMALL_GROUPS]: [0, 2] });
    expect(body.usersByCountry).toEqual({ [SMALL_GROUPS]: 2 });
  });

  it('cleans up expired data and unused files, and keeps everything else', async () => {
    const { prisma } = bundle.prismaHandle;
    const old = new Date(Date.now() - 10 * DAY_MS);
    const file = (
      id: string,
      kind: 'PRIVATE_ATTACHMENT' | 'PUBLIC_ATTACHMENT' | 'IMAGE',
      createdAt: Date,
    ) => ({
      id,
      kind,
      originalName: 'cv.pdf',
      mimeType: 'application/pdf',
      extension: 'pdf',
      sizeBytes: 1,
      storageKey: `attachments/${id}.pdf`,
      createdAt,
    });
    await prisma.mediaFile.createMany({
      data: [
        file('old-private', 'PRIVATE_ATTACHMENT', old),
        file('new-private', 'PRIVATE_ATTACHMENT', new Date()),
        file('old-public', 'PUBLIC_ATTACHMENT', old),
        file('old-image', 'IMAGE', old),
        file('attached', 'PUBLIC_ATTACHMENT', old),
        file('in-a-text', 'IMAGE', old),
        file('logo', 'IMAGE', old),
        { ...file('its-copy', 'PUBLIC_ATTACHMENT', old), copyOfId: 'old-private' },
      ],
    });
    const { storage } = bundle.deps;
    for (const id of ['old-private', 'its-copy', 'attached']) {
      await storage.put(`attachments/${id}.pdf`, Buffer.from('%PDF'), {
        contentType: 'application/pdf',
      });
    }
    await prisma.appConfiguration.update({ where: { id: 1 }, data: { appLogoMediaId: 'logo' } });
    await expectOk(
      admin('POST', '/topics', {
        type: 'STANDARD',
        name: 'Budget',
        subjects: [{ type: 'SECTION', name: 'ESN Leiden' }],
        content: '<p><img src="/api/v1/media/images/in-a-text" alt="" /></p>',
        ...(await createTopicContext(admin)),
        attachments: [
          { mediaFileId: 'attached', label: 'Budget' },
          // Still in a topic, but the application it comes from is gone
          { mediaFileId: 'its-copy', label: 'CV' },
        ],
      }),
    );
    await prisma.userDraft.createMany({
      data: [old, new Date(Date.now() + DAY_MS)].map((expiresAt) => ({
        userId: 'delegate_nl',
        type: 'QUESTION' as const,
        refId: 'topic',
        text: 'Draft',
        expiresAt,
      })),
    });

    const news = {
      userId: 'delegate_nl',
      event: 'topic.answer',
      targetType: 'topic',
      title: 'Budget',
      path: '/topics/a',
    };
    await prisma.notification.createMany({
      data: [
        { ...news, id: 'old', targetId: 'a', createdAt: new Date(Date.now() - 91 * DAY_MS) },
        { ...news, id: 'new', targetId: 'b' },
      ],
    });

    // Not around an assembly
    const event = await prisma.gaEvent.create({ data: { name: 'GA', startsOn: new Date() } });
    await expectOk(admin('POST', '/statistics/cleanup'));
    expect(await prisma.mediaFile.count()).toBe(8);
    await prisma.gaEvent.delete({ where: { id: event.id } });

    const { body } = await admin<CleanupResultDto>('POST', '/statistics/cleanup');
    expect(body).toEqual({
      sessions: 0,
      drafts: 0,
      statistics: 0,
      notifications: 0,
      applications: 0,
      delegations: 0,
      motions: 0,
      agendaAmendments: 0,
      speakerRequests: 0,
      voterAddresses: 0,
      voterEmails: 0,
      files: 4,
    });
    const files = await prisma.mediaFile.findMany({ orderBy: { id: 'asc' } });
    expect(files.map(({ id }) => id)).toEqual(['attached', 'in-a-text', 'logo', 'new-private']);
    expect(await storage.exists('attachments/attached.pdf')).toBe(true);
    expect(await storage.exists('attachments/old-private.pdf')).toBe(false);
    expect(await storage.exists('attachments/its-copy.pdf')).toBe(false);
    expect(await prisma.userDraft.count()).toBe(1);
    expect(await prisma.notification.count()).toBe(1);
  });
});
