import type {
  AuthUser,
  PermissionRoleDto,
  SavePermissionRoleInput,
  VotingResultsDto,
  VotingSessionDto,
} from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createVote } from '../setup/voting.js';

const SEATS = [
  { voterIdentifier: 'NL', label: 'ESN Netherlands', holderUserId: 'delegate_nl' },
  { voterIdentifier: 'IT', label: 'ESN Italy', holderUserId: 'delegate_it' },
];

describe('Permission roles (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let sam: ApiClient;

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
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
    [admin, sam] = await Promise.all([apiAs(bundle, 'admin'), apiAs(bundle, 'scrutineer')]);
  });

  const createRole = (input: Partial<SavePermissionRoleInput>) =>
    expectOk(
      admin<PermissionRoleDto>('POST', '/permission-roles', {
        name: 'Test role',
        permissions: ['voting.view'],
        ...input,
      }),
    );
  const giveRole = async (id: string, change: Partial<SavePermissionRoleInput>) => {
    const { roles } = await expectOk(
      admin<{ roles: PermissionRoleDto[] }>('GET', '/permission-roles'),
    );
    const role = roles.find((entry) => entry.id === id);
    if (!role) throw new Error(`No role ${id}`);
    const { name, permissions } = role;
    await expectOk(admin('PUT', `/permission-roles/${id}`, { name, permissions, ...change }));
  };
  const permissionsOf = async (client: ApiClient) =>
    (await expectOk(client<AuthUser>('GET', '/auth/me'))).permissions;

  it('comes with ready-made roles', async () => {
    const { roles } = await expectOk(
      admin<{ roles: PermissionRoleDto[] }>('GET', '/permission-roles'),
    );
    expect(roles.map((role) => role.name)).toEqual([
      'Arbitration Board',
      'Audit Commission',
      'Calls managers',
      'GA CT',
      'Home page managers',
      'International Board',
      'National boards',
      'Organising Committee',
      'Proposers',
      'Right to propose',
      'Scrutineer',
    ]);
    expect(roles.flatMap((role) => role.esnRoles)).toEqual([]);
    expect(await permissionsOf(await apiAs(bundle, 'dashboard_mgr'))).toContain('dashboard.manage');
    expect(await permissionsOf(await apiAs(bundle, 'opp_mgr'))).toContain('opportunities.manage');
    expect(await permissionsOf(sam)).toEqual([]);
  });

  it('adds up several roles and takes them away at once', async () => {
    const first = await createRole({ members: ['SCRUTINEER'] });
    await createRole({ name: 'Other', permissions: ['topics.review'], members: ['scrutineer'] });
    expect((await permissionsOf(sam)).sort()).toEqual(['topics.review', 'voting.view']);

    await expectOk(admin('DELETE', `/permission-roles/${first.id}`));
    expect(await permissionsOf(sam)).toEqual(['topics.review']);
  });

  it('gives a role to everybody with an ESN role, but not to who is banned', async () => {
    // "scrutineer" is a national board member in ESN Accounts
    await giveRole('role-chairing-team', { esnRoles: ['NATIONAL_BOARD'] });
    expect(await permissionsOf(sam)).toContain('topics.manage');
    expect(await permissionsOf(await apiAs(bundle, 'delegate_nl'))).toEqual([]);

    await bundle.deps.prisma.user.update({
      where: { id: 'scrutineer' },
      data: { bannedAt: new Date() },
    });
    expect(await permissionsOf(sam)).toEqual([]);
  });

  it('gives the International Board its own open calls and the calendar, and nothing else', async () => {
    await giveRole('role-international-board', { esnRoles: ['INTERNATIONAL_BOARD'] });
    const board = await apiAs(bundle, 'board_member');
    expect((await permissionsOf(board)).sort()).toEqual([
      'calendar.manage',
      'opportunities.create',
    ]);
  });

  it('lets the Audit Commission look at everything in a vote and change nothing', async () => {
    await giveRole('role-audit-commission', { members: ['scrutineer'] });
    const draft = await expectOk(
      admin<VotingSessionDto>('POST', '/voting-sessions', { name: 'Draft', type: 'FORM_SECRET' }),
    );
    const vote = await createVote(admin, { seats: SEATS });

    const seen = await expectOk(sam<VotingSessionDto>('GET', `/voting-sessions/${vote.id}`));
    expect(seen.tickets).toHaveLength(2);
    await expectOk(sam('GET', `/voting-sessions/${draft.id}`));

    // Nobody sees how an open vote is going
    const early = await sam('GET', `/voting-sessions/${vote.id}/results`);
    expect(early.status).toBe(409);
    expect((await sam('POST', `/voting-sessions/${vote.id}/stop`)).status).toBe(403);

    await expectOk(admin('POST', `/voting-sessions/${vote.id}/stop`));
    await expectOk(sam<VotingResultsDto>('GET', `/voting-sessions/${vote.id}/results`));
    expect((await sam('POST', `/voting-sessions/${vote.id}/publish-results`)).status).toBe(403);
  });

  it('gives who manages votes everything, and nobody a way to get more', async () => {
    await createRole({ permissions: ['voting.manage'], members: ['scrutineer'] });
    expect((await permissionsOf(sam)).sort()).toEqual(['voting.manage', 'voting.view']);
    const vote = await createVote(sam, { seats: SEATS });
    await expectOk(sam('POST', `/voting-sessions/${vote.id}/stop`));
    await expectOk(sam('POST', `/voting-sessions/${vote.id}/publish-results`));
    expect((await sam('DELETE', `/voting-sessions/${vote.id}`)).status).toBe(204);

    const role = { name: 'Mine', permissions: ['topics.manage'], members: ['scrutineer'] };
    expect((await sam('POST', '/permission-roles', role)).status).toBe(403);
    expect((await sam('GET', '/configurations')).status).toBe(403);
  });

  it('needs access to an application before it can become a topic', async () => {
    await createRole({ permissions: ['topics.manage'], members: ['scrutineer'] });
    const opportunity = await expectOk(
      admin<{ id: string }>('POST', '/opportunities', {
        name: 'Treasurer',
        publishedSince: new Date(Date.now() - 1000).toISOString(),
      }),
    );
    const nl = await apiAs(bundle, 'delegate_nl');
    const applications = `/opportunities/${opportunity.id}/applications`;
    const { id } = await expectOk(nl<{ id: string }>('POST', applications, { motivation: 'Me' }));
    await expectOk(admin('POST', `${applications}/${id}/approve`, {}));
    const [category, event] = await Promise.all([
      expectOk(admin<{ id: string }>('POST', '/categories', { name: 'C', color: 'dark' })),
      expectOk(admin<{ id: string }>('POST', '/events', { name: 'E' })),
    ]);
    const input = {
      applicationId: id,
      categoryId: category.id,
      eventId: event.id,
      publicFileIds: [],
    };
    expect((await sam('POST', '/topics/from-application', input)).status).toBe(403);

    await createRole({
      name: 'Both',
      permissions: ['opportunities.manage'],
      members: ['scrutineer'],
    });
    expect((await sam('POST', '/topics/from-application', input)).status).toBe(201);
  });

  it('refuses two roles with one name, and unknown permissions', async () => {
    await createRole({});
    const again = await admin('POST', '/permission-roles', {
      name: 'Test role',
      permissions: ['voting.view'],
    });
    expect(again).toMatchObject({ status: 409, body: { error: { code: 'ROLE_NAME_TAKEN' } } });
    const unknown = await admin('POST', '/permission-roles', { name: 'X', permissions: ['all'] });
    expect(unknown.status).toBe(400);
  });

  it('takes voting away from a banned scrutineer', async () => {
    await giveRole('role-scrutineer', { members: ['scrutineer'] });
    const draft = await expectOk(
      admin<VotingSessionDto>('POST', '/voting-sessions', { name: 'Draft', type: 'FORM_SECRET' }),
    );
    const open = await createVote(admin, { seats: SEATS });
    const seatsSeen = async () =>
      (await expectOk(sam<VotingSessionDto>('GET', `/voting-sessions/${open.id}`))).tickets.length;
    expect((await sam('GET', `/voting-sessions/${draft.id}`)).status).toBe(200);
    expect(await seatsSeen()).toBe(2);

    await bundle.deps.prisma.user.update({
      where: { id: 'scrutineer' },
      data: { bannedAt: new Date() },
    });
    expect((await sam('GET', `/voting-sessions/${draft.id}`)).status).toBe(404);
    expect((await sam('GET', `/seat-lists/${open.id}`)).status).toBe(403);
    expect(await seatsSeen()).toBe(0);
  });

  it('strips legacy dashboard and opportunities manager permissions when banned', async () => {
    const dashMgr = await apiAs(bundle, 'dashboard_mgr');
    const oppMgr = await apiAs(bundle, 'opp_mgr');
    expect(await permissionsOf(dashMgr)).toContain('dashboard.manage');
    expect(await permissionsOf(oppMgr)).toContain('opportunities.manage');

    await bundle.deps.prisma.user.updateMany({
      where: { id: { in: ['dashboard_mgr', 'opp_mgr'] } },
      data: { bannedAt: new Date() },
    });

    expect(await permissionsOf(dashMgr)).toEqual([]);
    expect(await permissionsOf(oppMgr)).toEqual([]);
    expect(
      (await dashMgr('POST', '/useful-links', { title: 'Blocked', url: 'https://esn.org' })).status,
    ).toBe(403);
    expect((await oppMgr('POST', '/opportunities', { name: 'Blocked' })).status).toBe(403);
  });
});
