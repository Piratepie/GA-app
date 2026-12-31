import { readFileSync } from 'node:fs';
import type { DelegationListDto, RegionDto, RegionListDto, SaveRegionInput } from '@ga-app/shared';
import { createGaEventRow, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { createOrganisations, uploadLetter, votingDelegate } from '../setup/delegations.js';
import { expectOk } from '../setup/expect-ok.js';
import { dayFromNow } from '../setup/proposals.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

describe('Regions and their coordinators (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let coordinator: ApiClient;
  let eventId: string;
  let no: Record<string, string>;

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
    [admin, coordinator] = [await apiAs(bundle, 'admin'), await apiAs(bundle, 'restricted_user')];
    eventId = (await createGaEventRow(pool, { name: 'GA' })).id;
    await expectOk(admin('PUT', `/events/${eventId}`, { name: 'GA', startsOn: dayFromNow(30) }));
    no = await createOrganisations(bundle, {
      NL: 'Netherlands',
      BE: 'Belgium',
      IT: 'Italy',
      ES: 'Spain',
    });
  });

  const region = (
    name: string,
    codes: string[],
    coordinatorIds: string[] = [],
  ): SaveRegionInput => ({
    name,
    organisationCodes: codes,
    coordinatorIds,
    updatedAt: null,
  });
  const add = (input: SaveRegionInput) => expectOk(admin<RegionDto>('POST', '/regions', input));
  const change = ({ id, updatedAt }: RegionDto, input: SaveRegionInput) =>
    expectOk(admin<RegionDto>('PUT', `/regions/${id}`, { ...input, updatedAt }));
  const seenBy = (client: ApiClient) =>
    expectOk(client<DelegationListDto>('GET', `/delegations?eventId=${eventId}`));
  const register = (code: string, input: object) =>
    expectOk(admin<{ id: string }>('PUT', `/delegations/${eventId}/${no[code]}`, input));

  it('keeps an organisation in one region, and accepts who has not signed in yet', async () => {
    const north = await add(region('North', ['NL', 'BE'], ['Somebody_New ']));
    expect(north.coordinators).toEqual([{ id: 'somebody_new', name: 'somebody_new' }]);
    const south = await add(region('South', ['BE', 'IT']));
    const { regions } = await expectOk(admin<RegionListDto>('GET', '/regions'));
    expect(regions).toMatchObject([
      { name: 'North', organisationCodes: ['NL'] },
      { name: 'South', organisationCodes: ['BE', 'IT'] },
    ]);

    const taken = { ...region('North', []), updatedAt: south.updatedAt };
    expect((await admin('PUT', `/regions/${south.id}`, taken)).body).toMatchObject({
      error: { code: 'REGION_NAME_TAKEN' },
    });
    expect((await admin('PUT', '/regions/nothing', region('East', []))).status).toBe(404);
    expect((await change(south, region('South', ['IT']))).organisationCodes).toEqual(['IT']);
    await expectOk(admin('DELETE', `/regions/${north.id}`));
    expect(await bundle.deps.prisma.nationalOrganisation.count()).toBe(4);
  });

  it('starts with the regions of ESN, which administrators can change', async () => {
    const migration = readFileSync(
      new URL('../../prisma/migrations/0076_regions/migration.sql', import.meta.url),
      'utf8',
    );
    await bundle.prismaHandle.pool.query(migration.slice(migration.indexOf('INSERT INTO')));
    const list = async () => (await expectOk(admin<RegionListDto>('GET', '/regions'))).regions;
    const codesOf = async (id: string) =>
      (await list()).find((entry) => entry.id === id)?.organisationCodes;
    expect((await list()).map((entry) => entry.organisationCodes.length)).toEqual([8, 8, 15, 5, 9]);

    // Germany is in the region before it is in the list.
    const wep = (await list()).find(({ id }) => id === 'region-wep') as RegionDto;
    await change(wep, region(wep.name, wep.organisationCodes, ['restricted_user']));
    const seen = async () => (await seenBy(coordinator)).regions[0]?.organisations;
    expect((await seen())?.map(({ code }) => code)).toEqual(['BE', 'NL']);
    await createOrganisations(bundle, { DE: 'Germany' });
    expect((await seen())?.map(({ code }) => code)).toEqual(['BE', 'DE', 'NL']);

    await add(region('Benelux', ['NL', 'BE', 'LU']));
    expect(await codesOf('region-wep')).toEqual(['CH', 'DE', 'GB', 'IE', 'LI', 'UK']);
    await expectOk(admin('DELETE', '/regions/region-cep'));
    expect(await list()).toHaveLength(5);
  });

  it('keeps an organisation in its region when its code changes', async () => {
    await add(region('North', ['BE', 'LU'], ['restricted_user']));
    const rename = (from: string, code: string) =>
      expectOk(
        admin('PUT', `/national-organisations/${no[from]}`, {
          code,
          name: `Now ${code}`,
          sectionCount: 3,
          hasVotingRight: true,
        }),
      );
    await rename('BE', 'BEL');
    await rename('NL', 'LU');
    const [north] = (await seenBy(coordinator)).regions;
    expect(north?.organisations.map(({ code }) => code)).toEqual(['BEL', 'LU']);
  });

  it('refuses to save over what another administrator changed', async () => {
    const north = await add(region('North', ['NL', 'BE'], ['restricted_user']));
    const saveOld = (updatedAt: string | null) =>
      admin('PUT', `/regions/${north.id}`, {
        ...region('Far north', ['NL', 'BE'], ['restricted_user']),
        updatedAt,
      });
    const withoutCoordinator = await change(north, region('North', ['NL', 'BE']));
    expect((await saveOld(north.updatedAt)).body).toMatchObject({
      error: { code: 'REGION_CHANGED' },
    });
    expect((await saveOld(null)).status).toBe(409);
    expect((await seenBy(coordinator)).regions).toEqual([]);

    // Moving Belgium away changes North as well.
    await add(region('South', ['BE']));
    expect((await saveOld(withoutCoordinator.updatedAt)).status).toBe(409);
  });

  it('shows a coordinator the registrations of the region, and nothing else', async () => {
    const documentId = await uploadLetter(admin);
    const netherlands = await register('NL', { ...votingDelegate('delegate_nl'), documentId });
    await register('IT', votingDelegate('delegate_it'));
    await bundle.deps.prisma.delegation.update({
      where: { id: netherlands.id },
      data: {
        status: 'RETURNED',
        reviewNote: 'Not signed',
        signedById: 'delegate_nl',
        signedAt: new Date(),
        proxyAnswer: 'ACCEPTED',
        proxyAnsweredById: 'delegate_it',
        proxyAnsweredAt: new Date(),
      },
    });
    expect(await seenBy(coordinator)).toMatchObject({ regions: [], delegations: [] });

    const north = await add(region('North', ['NL', 'BE'], ['restricted_user']));
    const seen = await seenBy(coordinator);
    expect(seen.regions).toEqual([
      {
        id: north.id,
        name: 'North',
        organisations: [
          { id: no.BE, code: 'BE', name: 'Belgium' },
          { id: no.NL, code: 'NL', name: 'Netherlands' },
        ],
      },
    ]);
    expect(seen.canManage).toBe(false);
    expect(seen.delegations).toHaveLength(1);
    expect(seen.delegations[0]).toMatchObject({
      organisation: { code: 'NL' },
      status: 'RETURNED',
      reviewNote: 'Not signed',
      voter: { id: 'delegate_nl' },
      // The coordinator needs none of these to help.
      document: null,
      submittedBy: null,
      signedBy: null,
      signedAt: null,
      proxyAcceptedBy: null,
      proxyAcceptedAt: null,
      canEdit: false,
    });
    expect((await coordinator('GET', `/media/attachments/${documentId}`)).status).toBe(403);
    const path = `/delegations/${eventId}/${no.NL}`;
    expect((await coordinator('PUT', path, votingDelegate('delegate_nl'))).status).toBe(403);
    expect((await seenBy(await apiAs(bundle, 'delegate_it'))).delegations).toHaveLength(1);
  });

  it('stops at once when somebody is no longer a coordinator, or is banned', async () => {
    await register('NL', votingDelegate('delegate_nl'));
    const north = await add(region('North', ['NL'], ['restricted_user']));
    expect((await seenBy(coordinator)).delegations).toHaveLength(1);

    await bundle.deps.prisma.user.update({
      where: { id: 'restricted_user' },
      data: { bannedAt: new Date() },
    });
    expect(await seenBy(coordinator)).toMatchObject({ regions: [], delegations: [] });
    await bundle.deps.prisma.user.update({
      where: { id: 'restricted_user' },
      data: { bannedAt: null },
    });
    await change(north, region('North', ['NL']));
    expect(await seenBy(coordinator)).toMatchObject({ regions: [], delegations: [] });
  });
});
