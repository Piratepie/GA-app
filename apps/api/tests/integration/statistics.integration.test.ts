import {
  type AgendaDto,
  type GaEventDto,
  SMALL_GROUPS,
  type StatisticEntityType,
  type StatisticsDto,
  type StatisticsOverviewDto,
} from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createVote } from '../setup/voting.js';

const DAY_MS = 24 * 60 * 60_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

describe('Statistics of the whole app (PostgreSQL 18)', () => {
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
  });

  const query = (extra: Record<string, string> = {}) =>
    new URLSearchParams({
      since: daysAgo(6).toISOString(),
      to: new Date().toISOString(),
      granularity: 'DAILY',
      ...extra,
    });

  const overview = (client = admin, extra: Record<string, string> = {}) =>
    expectOk(client<StatisticsOverviewDto>('GET', `/statistics/overview?${query(extra)}`));

  /** `people` readers of one section, named after it so that the same people come back. */
  async function readers(
    country: string,
    section: string,
    people: number,
    options: { at?: Date; entityType?: StatisticEntityType; entityId?: string } = {},
  ) {
    const { at = new Date(), entityType = 'TOPICS', entityId = '' } = options;
    for (let index = 0; index < people; index += 1) {
      await bundle.deps.statistics.recordRead(
        entityType,
        entityId,
        { id: `${section}-${index}`, country, section },
        at,
      );
    }
  }

  it('counts people once, and compares with the period before', async () => {
    await readers('Italy', 'ESN Roma', 4);
    await readers('Italy', 'ESN Roma', 2, { at: daysAgo(3), entityType: 'AGENDA' });
    await readers('Italy', 'ESN Roma', 3, { at: daysAgo(9) });

    const result = await overview();
    expect(result).toMatchObject({ people: 4, peopleReturning: 2, peopleBefore: 3 });
    expect(result.timeline).toHaveLength(7);
    expect(result.timeline.map(({ people }) => people)).toEqual([0, 0, 0, 2, 0, 0, 4]);
    expect(result.byType).toEqual([
      { entityType: 'TOPICS', people: 4 },
      { entityType: 'AGENDA', people: 2 },
    ]);

    const agenda = await overview(admin, { entityType: 'AGENDA' });
    expect(agenda.people).toBe(2);
    expect(agenda.byType).toHaveLength(2);
  });

  it('gives no number for small countries and sections, nor a way to work it out', async () => {
    await readers('Italy', 'ESN Roma', 6);
    await readers('Italy', 'ESN Bari', 5);
    await readers('Italy', 'ESN Pisa', 1);
    await readers('Spain', 'ESN Leon', 4);
    await readers('Malta', 'ESN Malta', 1);

    const { countries, sections, smallestGroup, ...rest } = await overview();
    // Only unsuppressed groups count towards readerCountries / readerSections.
    expect(rest).toMatchObject({ people: 17, readerCountries: 1, readerSections: 1 });
    const people = (rows: ReadonlyArray<{ name: string; people: number | null }>, name: string) =>
      rows.find((row) => row.name === name)?.people;
    expect(smallestGroup).toBe(3);
    expect(people(countries, 'Italy')).toBe(12);
    // Malta is small. With Spain visible, the total would still tell how many it had.
    expect(people(countries, 'Malta')).toBeNull();
    expect(people(countries, 'Spain')).toBeNull();
    expect(people(sections, 'ESN Roma')).toBe(6);
    expect(people(sections, 'ESN Pisa')).toBeNull();
    expect(people(sections, 'ESN Bari')).toBeNull();
    expect(people(sections, 'ESN Leon')).toBeNull();

    const one = await expectOk(
      admin<StatisticsDto>('GET', `/statistics?${query({ entityType: 'TOPICS' })}`),
    );
    // Complementary suppression merges Spain with Malta so Malta's exact count is not isolated.
    expect(one.usersByCountry).toEqual({ Italy: 12, [SMALL_GROUPS]: 5 });
    expect(JSON.stringify(one)).not.toContain('Malta');
    expect(JSON.stringify(one)).not.toContain('Spain');
    expect(one.totals).toEqual({ users: 17, countries: 3, sections: 5 });
  });

  it('omits SMALL_GROUPS when the combined small groups are still below smallestGroup', async () => {
    await readers('Malta', 'ESN Malta', 1);
    await readers('Cyprus', 'ESN Nicosia', 1);

    const { readerCountries, readerSections } = await overview();
    expect({ readerCountries, readerSections }).toEqual({ readerCountries: 0, readerSections: 0 });

    const stats = await expectOk(
      admin<StatisticsDto>('GET', `/statistics?${query({ entityType: 'TOPICS' })}`),
    );
    expect(stats.usersByCountry).toEqual({});
    expect(stats.byCountry).toEqual({});
    expect(stats.usersBySection).toEqual({});
    expect(stats.bySection).toEqual({});
  });

  it('suppresses hourly buckets below smallestGroup even for large countries', async () => {
    const now = new Date();
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60_000);
    await readers('Italy', 'ESN Roma', 1, { at: twoHoursAgo });
    await readers('Italy', 'ESN Bari', 3, { at: now });

    const stats = await expectOk(
      admin<StatisticsDto>(
        'GET',
        `/statistics?${query({
          entityType: 'TOPICS',
          since: twoHoursAgo.toISOString(),
          to: now.toISOString(),
          granularity: 'HOURLY',
        })}`,
      ),
    );
    expect(stats.usersByCountry).toEqual({ Italy: 4 });
    // The 1-reader hour is suppressed to 0; only the 3-reader hour is shown.
    expect(stats.byCountry.Italy).toEqual([0, 0, 3]);
  });

  it('names every group when an administrator sets the limit to one', async () => {
    await readers('Malta', 'ESN Malta', 1);
    await bundle.prismaHandle.prisma.appConfiguration.update({
      where: { id: 1 },
      data: { statisticsSmallestGroup: 1 },
    });
    const { countries, readerCountries, readerSections } = await overview();
    expect(countries.find(({ name }) => name === 'Malta')?.people).toBe(1);
    expect({ readerCountries, readerSections }).toEqual({ readerCountries: 1, readerSections: 1 });

    const stats = await expectOk(
      admin<StatisticsDto>('GET', `/statistics?${query({ entityType: 'TOPICS' })}`),
    );
    expect(stats.usersByCountry).toEqual({ Malta: 1 });
    expect(stats.byCountry.Malta?.at(-1)).toBe(1);
  });

  it('counts the members who signed in per country', async () => {
    const { prisma } = bundle.prismaHandle;
    await prisma.user.updateMany({ data: { lastLoginAt: null } });
    await prisma.user.updateMany({
      where: { id: { in: ['admin', 'delegate_nl'] } },
      data: { lastLoginAt: new Date() },
    });
    await prisma.user.update({ where: { id: 'admin' }, data: { createdAt: daysAgo(100) } });

    const { accounts, newAccounts, countries } = await overview();
    expect({ accounts, newAccounts }).toEqual({ accounts: 2, newAccounts: 1 });
    expect(countries.find(({ name }) => name === 'Netherlands')?.accounts).toBe(1);
  });

  it('counts who opens the agenda and proposals, and lists what is read most', async () => {
    const event = await expectOk(admin<GaEventDto>('POST', '/events', { name: 'GA 2027' }));
    await expectOk(admin<AgendaDto>('GET', `/agenda?eventId=${event.id}`));
    expect((await overview()).byType).toEqual([]);

    await bundle.prismaHandle.prisma.agenda.upsert({
      where: { eventId: event.id },
      create: { eventId: event.id, isPublished: true },
      update: { isPublished: true },
    });
    await expectOk(nl('GET', `/agenda?eventId=${event.id}`));
    const proposal = {
      eventId: event.id,
      kind: 'OTHER',
      title: 'A greener assembly',
      rationale: '',
      proposer: 'ORGANISATION',
      proposerName: 'ESN Netherlands',
      submittedById: 'admin',
    } as const;
    await bundle.prismaHandle.prisma.proposal.createMany({
      data: [
        { ...proposal, id: 'published', status: 'PUBLISHED' },
        { ...proposal, id: 'draft', title: 'Still secret' },
      ],
    });
    await expectOk(nl('GET', '/proposals/published'));
    await expectOk(admin('GET', '/proposals/published'));
    await expectOk(admin('GET', '/proposals/draft'));
    await readers('Italy', 'ESN Roma', 1, { entityType: 'PROPOSALS', entityId: 'draft' });

    const { byType, mostRead, activity } = await overview();
    expect(byType).toEqual([
      { entityType: 'PROPOSALS', people: 3 },
      { entityType: 'AGENDA', people: 1 },
    ]);
    expect(mostRead).toEqual([
      { entityType: 'PROPOSALS', entityId: 'published', name: 'A greener assembly', people: 2 },
    ]);
    expect(activity.proposals).toBe(2);
  });

  it('does not name news that is a draft, scheduled or archived', async () => {
    const news = { content: '<p>Text</p>', date: daysAgo(1) };
    await bundle.prismaHandle.prisma.communication.createMany({
      data: [
        { ...news, id: 'public', name: 'Registration is open' },
        { ...news, id: 'draft', name: 'Not finished', isDraft: true },
        { ...news, id: 'scheduled', name: 'Tomorrow', date: daysAgo(-1) },
        { ...news, id: 'archived', name: 'Old', archivedAt: new Date() },
      ],
    });
    for (const entityId of ['public', 'draft', 'scheduled', 'archived']) {
      await readers('Italy', 'ESN Roma', 1, { entityType: 'COMMUNICATIONS', entityId });
    }
    expect((await overview()).mostRead.map(({ name }) => name)).toEqual(['Registration is open']);
  });

  it('shows the turnout of votes that ended, only to people who can see votes', async () => {
    const { prisma } = bundle.prismaHandle;
    const seats = ['NL-1', 'NL-2'].map((voterIdentifier) => ({
      voterIdentifier,
      label: voterIdentifier,
      holderUserId: 'delegate_nl',
    }));
    const { id } = await createVote(admin, { seats });
    await prisma.votingTicket.updateMany({
      where: { sessionId: id, voterIdentifier: 'NL-1' },
      data: { votedAt: new Date() },
    });
    expect((await overview()).turnout).toEqual([]);

    await prisma.votingSession.update({
      where: { id },
      data: { startsAt: daysAgo(2), endsAt: daysAgo(1) },
    });
    expect((await overview()).turnout).toEqual([{ id, name: 'Budget 2027', seats: 2, voted: 1 }]);

    await prisma.permissionRole.create({
      data: {
        name: 'Analyst',
        permissions: ['statistics.view'],
        members: { create: { userId: 'delegate_nl' } },
      },
    });
    expect((await overview(nl)).turnout).toBeNull();
  });
});
