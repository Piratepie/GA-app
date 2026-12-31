import type {
  AuthUser,
  PermissionRoleDto,
  SavePermissionRoleInput,
  VotingResultsDto,
  VotingSessionDto,
  VotingSessionSummaryDto,
} from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createVote, seatOf } from '../setup/voting.js';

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
      'Check-in helper',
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
    expect(seen.myPermissions).toEqual(['voting.view']);
    await expectOk(sam('GET', `/voting-sessions/${draft.id}`));

    // Nobody sees how an open vote is going
    const early = await sam('GET', `/voting-sessions/${vote.id}/results`);
    expect(early.status).toBe(409);
    expect((await sam('POST', `/voting-sessions/${vote.id}/stop`)).status).toBe(403);

    await expectOk(admin('POST', `/voting-sessions/${vote.id}/stop`));
    await expectOk(sam<VotingResultsDto>('GET', `/voting-sessions/${vote.id}/results`));
    expect((await sam('POST', `/voting-sessions/${vote.id}/publish-results`)).status).toBe(403);
  });

  it('limits a helper to one vote and to what the role allows there', async () => {
    const mine = await createVote(admin, { type: 'ROLL_CALL', seats: SEATS, start: false });
    const other = await createVote(admin, { type: 'ROLL_CALL', seats: SEATS, start: false });
    const helpers = [{ userId: 'scrutineer', roleId: 'role-check-in' }];
    await expectOk(admin('PUT', `/voting-sessions/${mine.id}`, { helpers }));

    const presence = (session: VotingSessionDto) =>
      sam('PUT', `/voting-sessions/${session.id}/tickets/${seatOf(session, 'NL')}/presence`, {
        present: true,
      });
    expect((await presence(mine)).status).toBe(200);
    expect((await presence(other)).status).toBe(403);
    const publish = await sam('POST', `/voting-sessions/${mine.id}/roll-call/results`, {
      publish: true,
    });
    expect(publish.status).toBe(403);
    expect(await permissionsOf(sam)).toEqual([]);

    const { sessions } = await expectOk(
      sam<{ sessions: VotingSessionSummaryDto[] }>('GET', '/voting-sessions'),
    );
    expect(sessions.filter((session) => session.canManage).map(({ id }) => id)).toEqual([mine.id]);

    // An ordinary member does not see who helps
    const nl = await apiAs(bundle, 'delegate_nl');
    const asMember = await expectOk(nl<VotingSessionDto>('GET', `/voting-sessions/${mine.id}`));
    expect(asMember.helpers).toEqual([]);
    expect(asMember.canManage).toBe(false);
  });

  it('keeps unpublished results from a helper who only hands out seats', async () => {
    const role = await createRole({ permissions: ['voting.seats'] });
    const vote = await createVote(admin, { seats: SEATS });
    await expectOk(admin('POST', `/voting-sessions/${vote.id}/stop`));
    await bundle.deps.prisma.votingHelper.create({
      data: { sessionId: vote.id, userId: 'scrutineer', roleId: role.id },
    });
    expect((await sam('GET', `/voting-sessions/${vote.id}/results`)).status).toBe(403);
    expect((await sam('GET', `/voting-sessions/${vote.id}/results/export`)).status).toBe(403);
  });

  it('does not let anybody give themselves more', async () => {
    await createRole({ permissions: ['voting.setup'], members: ['scrutineer'] });
    const vote = await createVote(admin, { seats: SEATS, start: false });
    const change = (body: unknown) => sam('PUT', `/voting-sessions/${vote.id}`, body);

    expect((await change({ scrutineers: ['scrutineer'] })).status).toBe(403);
    expect(
      (await change({ helpers: [{ userId: 'scrutineer', roleId: 'role-scrutineer' }] })).status,
    ).toBe(403);
    // The form sends the lists along unchanged
    const renamed = await change({ name: 'Renamed', scrutineers: [], helpers: [] });
    expect(renamed.status).toBe(200);
    expect(renamed.body.myPermissions).toEqual(['voting.setup']);

    const role = { name: 'Mine', permissions: ['voting.run'], members: ['scrutineer'] };
    expect((await sam('POST', '/permission-roles', role)).status).toBe(403);
    expect((await sam('GET', '/configurations')).status).toBe(403);
  });

  it('makes whoever creates a vote its scrutineer', async () => {
    await createRole({ permissions: ['voting.create'], members: ['scrutineer'] });
    const mine = await createVote(sam, { seats: SEATS });
    expect(mine.scrutineers).toEqual(['scrutineer']);
    expect((await sam('DELETE', `/voting-sessions/${mine.id}`)).status).toBe(403);
  });

  it('separates counting hands from publishing the count', async () => {
    await createRole({ permissions: ['voting.run'], members: ['scrutineer'] });
    const vote = await createVote(admin, { type: 'IMMEDIATE', seats: SEATS, start: false });
    const save = (publish: boolean) =>
      sam('POST', `/voting-sessions/${vote.id}/immediate-results`, { ballotCounts: [], publish });
    expect((await save(false)).status).toBe(200);
    expect((await save(true)).status).toBe(403);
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

  it('strips session management permissions from a banned scrutineer', async () => {
    const draft = await expectOk(
      admin<VotingSessionDto>('POST', '/voting-sessions', { name: 'Draft', type: 'FORM_SECRET' }),
    );
    await expectOk(admin('PUT', `/voting-sessions/${draft.id}`, { scrutineers: ['scrutineer'] }));
    const open = await createVote(admin, { seats: SEATS, start: false });
    await expectOk(admin('PUT', `/voting-sessions/${open.id}`, { scrutineers: ['scrutineer'] }));
    await expectOk(
      admin('POST', `/voting-sessions/${open.id}/start`, {
        endsAt: new Date(Date.now() + 3_600_000).toISOString(),
      }),
    );

    expect((await sam('GET', `/voting-sessions/${draft.id}`)).status).toBe(200);
    const before = await expectOk(sam<VotingSessionDto>('GET', `/voting-sessions/${open.id}`));
    expect(before.canManage).toBe(true);
    expect(before.myPermissions).toContain('voting.run');

    await bundle.deps.prisma.user.update({
      where: { id: 'scrutineer' },
      data: { bannedAt: new Date() },
    });

    expect((await sam('GET', `/voting-sessions/${draft.id}`)).status).toBe(404);
    expect((await sam('POST', `/voting-sessions/${open.id}/stop`)).status).toBe(403);
    const after = await expectOk(sam<VotingSessionDto>('GET', `/voting-sessions/${open.id}`));
    expect(after.canManage).toBe(false);
    expect(after.myPermissions).toEqual([]);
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
