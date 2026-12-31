import type {
  AgendaDto,
  DelegationListDto,
  PostsListSchema,
  PracticePersonDto,
  RehearsalStatusDto,
  TopicsListDto,
  VotingResultsDto,
  VotingSessionDto,
  VotingSessionSummaryDto,
} from '@ga-app/shared';
import { createSessionCookie, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { createApp } from '../../src/app.js';
import { inspectAppRoutePolicies } from '../../src/core/permissions/policies.js';
import { openPlannedVotes } from '../../src/features/voting/planned-opening.js';
import { rehearsalDatabaseOf } from '../../src/rehearsal/database.js';
import { RehearsalHost } from '../../src/rehearsal/host.js';
import { PRACTICE_SEATS } from '../../src/rehearsal/people.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createVote, inMinutes } from '../setup/voting.js';

const PRACTICE_COOKIE = 'ga_rehearsal';

describe('Rehearsal (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let member: ApiClient;
  let databaseUrl: string;

  beforeAll(async () => {
    databaseUrl = process.env.TEST_DATABASE_URL ?? '';
    const oauth = { OAUTH_CLIENT_ID: 'id', OAUTH_CLIENT_SECRET: 'secret' };
    bundle = await createTestAppBundle(databaseUrl, oauth);
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
    admin = await apiAs(bundle, 'admin');
    member = await apiAs(bundle, 'delegate_nl');
  });

  afterAll(async () => {
    await admin('DELETE', '/rehearsal');
    await bundle.cleanup();
  });

  /** A client inside the practice GA, for a real user who chose this practice person. */
  async function play(personId: string | null, realUser = 'admin') {
    const real = (await createSessionCookie(bundle.prismaHandle.pool, realUser)).cookieHeader;
    let cookie = real;
    const raw = (method: string, path: string, body?: unknown) =>
      bundle.app.request(`/rehearsal/api/v1${path}`, {
        method,
        headers: { Cookie: cookie, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    const call = async <T = Record<string, unknown>>(
      method: string,
      path: string,
      body?: unknown,
    ) => {
      const res = await raw(method, path, body);
      const isJson = res.headers.get('content-type')?.includes('application/json');
      return { status: res.status, body: (isJson ? await res.json() : null) as T };
    };
    if (personId) {
      const entered = await raw('POST', '/practice/enter', { personId });
      expect(entered.status).toBe(204);
      const token = entered.headers.get('set-cookie')?.match(`${PRACTICE_COOKIE}=([^;]+)`)?.[1];
      expect(token).toBeTruthy();
      cookie = `${real}; ${PRACTICE_COOKIE}=${token}`;
    }
    return Object.assign(call, { raw });
  }

  type Player = Awaited<ReturnType<typeof play>>;

  async function findVote(player: Player, name: string): Promise<VotingSessionDto> {
    const { sessions } = await expectOk(
      player<{ sessions: VotingSessionSummaryDto[] }>('GET', '/voting-sessions'),
    );
    const found = sessions.find((session) => session.name === name);
    if (!found) throw new Error(`No vote ${name}`);
    return expectOk(player<VotingSessionDto>('GET', `/voting-sessions/${found.id}`));
  }

  /** Every row of the real database, to see that nothing in it changes. */
  async function realRows(): Promise<Record<string, unknown[]>> {
    const { pool } = bundle.prismaHandle;
    const tables = await pool.query<{ name: string }>(
      `SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`,
    );
    const rows: Record<string, unknown[]> = {};
    for (const { name } of tables.rows) {
      // Signing in is what the tests themselves do in the real app
      if (name === 'sessions') continue;
      const result = await pool.query(`SELECT to_jsonb(t) AS row FROM "${name}" t`);
      rows[name] = result.rows.map(({ row }) => JSON.stringify(row)).sort();
    }
    return rows;
  }

  async function databaseExists(): Promise<boolean> {
    const { rowCount } = await bundle.prismaHandle.pool.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [rehearsalDatabaseOf(databaseUrl).name],
    );
    return rowCount === 1;
  }

  const start = () => expectOk(admin<RehearsalStatusDto>('POST', '/rehearsal'));

  it('is off at first, and nobody can use the practice GA then', async () => {
    expect((await admin('GET', '/rehearsal')).body).toEqual({ isRunning: false, startedAt: null });
    const player = await play(null);
    expect(await player('GET', '/practice/people')).toMatchObject({
      status: 404,
      body: { error: { code: 'REHEARSAL_NOT_RUNNING' } },
    });
  });

  it('starts with people, seats and an agenda, and the real settings', async () => {
    await bundle.deps.prisma.appConfiguration.update({
      where: { id: 1 },
      data: {
        votingEntityLabel: 'Member section',
        allowedCountries: ['Belgium'],
      },
    });
    expect(await start()).toMatchObject({ isRunning: true });

    const chair = await play('practice_chair');
    const config = await expectOk(chair('GET', '/configurations'));
    expect(config).toMatchObject({
      votingEntityLabel: 'Member section',
      allowedCountries: [],
      administrators: ['practice_chair'],
    });
    const agenda = await expectOk(chair<AgendaDto>('GET', '/agenda'));
    expect(agenda.event?.name).toBe('Practice GA');
    expect(agenda.isPublished).toBe(true);
    expect(agenda.items).toHaveLength(6);
    expect((await findVote(chair, 'Practice budget')).tickets).toHaveLength(PRACTICE_SEATS.length);

    // Several people represent a country, and one of them votes
    const representative = await play('practice_atlantis_2');
    expect((await findVote(representative, 'Practice budget')).tickets).toEqual([]);
    const { delegations } = await expectOk(
      representative<DelegationListDto>('GET', '/delegations'),
    );
    expect(delegations).toMatchObject([
      {
        organisation: { name: 'Atlantis' },
        status: 'CONFIRMED',
        delegates: [{ id: 'practice_atlantis' }, { id: 'practice_atlantis_2' }],
        votingDelegate: { id: 'practice_atlantis' },
      },
    ]);

    // One delegate holds as many proxies as the Statutes allow
    const proxyHolder = await play('practice_moonbase');
    expect(
      (await findVote(proxyHolder, 'Practice budget')).tickets.map((seat) => seat.label).sort(),
    ).toEqual(['Moonbase', 'Utopia (proxy)', 'Xanadu (proxy)']);
    const { people } = await expectOk(
      chair<{ people: PracticePersonDto[] }>('GET', '/practice/people'),
    );
    expect(people.find((person) => person.id === 'practice_moonbase')?.proxyFor).toEqual([
      'Utopia',
      'Xanadu',
    ]);

    // Real members are not copied
    const { users } = await expectOk(
      chair<{ users: Array<{ id: string }> }>('GET', '/users?search=practice'),
    );
    expect(users.every((user) => user.id.startsWith('practice_'))).toBe(true);
  });

  it('only lets people in who may take part according to the real app', async () => {
    const outsider = await play(null, 'delegate_nl');
    expect((await outsider('GET', '/practice/people')).status).toBe(403);
    expect((await outsider('POST', '/practice/enter', { personId: 'practice_chair' })).status).toBe(
      403,
    );
    expect((await bundle.app.request('/rehearsal/api/v1/practice/people')).status).toBe(401);
    expect((await member('GET', '/rehearsal')).status).toBe(403);

    // A practice sign-in alone is worth nothing, and neither is one of the real app inside
    const chair = await play('practice_chair', 'admin');
    expect((await chair('GET', '/auth/me')).body).toMatchObject({ id: 'practice_chair' });
    const nobodyYet = await play(null);
    expect((await nobodyYet('GET', '/auth/me')).status).toBe(401);

    const role = await bundle.deps.prisma.permissionRole.create({
      data: {
        name: 'Trainee',
        permissions: ['rehearsal.join'],
        members: { create: { userId: 'delegate_nl' } },
      },
    });
    const trainee = await play('practice_avalon', 'delegate_nl');
    expect((await trainee('GET', '/auth/me')).status).toBe(200);
    expect((await member('POST', '/rehearsal')).status).toBe(403);
    // Losing the role in the real app ends the access at once
    await bundle.deps.prisma.permissionRole.delete({ where: { id: role.id } });
    expect((await trainee('GET', '/auth/me')).status).toBe(403);
  });

  it('does not offer a practice sign-in in the real app, or ESN Accounts in the practice GA', async () => {
    expect((await admin('GET', '/practice/people')).status).toBe(404);
    expect((await admin('POST', '/practice/enter', { personId: 'admin' })).status).toBe(404);
    const player = await play(null);
    expect((await player('GET', '/auth/cas/login')).status).toBe(404);
    expect((await player('GET', '/auth/cas/callback?ticket=ST-1')).status).toBe(404);
    expect((await player('GET', '/auth/oauth/login')).status).toBe(404);
    expect((await player('GET', '/auth/dev/users')).status).toBe(404);
    expect((await player('POST', '/practice/enter', { personId: 'admin' })).status).toBe(404);
  });

  it('runs a whole practice GA without changing or e-mailing anything real', async () => {
    const realVote = await createVote(admin, {
      seats: [{ voterIdentifier: 'NL', label: 'ESN Leiden', holderUserId: 'delegate_nl' }],
    });
    bundle.mailTransport.clear();
    const { activity_log: _before, ...before } = await realRows();
    await start();

    const chair = await play('practice_chair');
    const trainee = await play('practice_atlantis');

    // Roll call: the others check in, the trainee has to do it
    const rollCall = await findVote(chair, 'Roll call');
    await expectOk(chair('POST', `/voting-sessions/${rollCall.id}/start`, {}));
    const others = PRACTICE_SEATS.length - 2;
    expect((await chair('POST', `/practice/voting-sessions/${rollCall.id}/check-in`)).body).toEqual(
      { count: others },
    );
    const { tickets: missing } = await expectOk(
      trainee<VotingSessionDto>('GET', `/voting-sessions/${rollCall.id}`),
    );
    for (const seat of missing) {
      const url = `/voting-sessions/${rollCall.id}/tickets/${seat.id}/presence`;
      await expectOk(chair('PUT', url, { present: true }));
    }

    // Secret vote, with an e-mail to everybody and one to a real address
    const vote = await findVote(chair, 'Practice budget');
    const path = `/voting-sessions/${vote.id}`;
    expect((await chair('POST', `/practice${path}/vote`)).body).toMatchObject({
      error: { code: 'VOTING_NOT_STARTED' },
    });
    await expectOk(chair('POST', `${path}/start`, { endsAt: inMinutes(30), sendOpenEmail: true }));
    const guest = (await findVote(chair, 'Practice budget')).tickets.find((seat) => seat.isGuest);
    const code = await expectOk(
      chair<{ voteUrl: string }>('POST', `${path}/tickets/${guest?.id}/guest-code`, {
        sendEmail: true,
        email: 'real.person@esn.org',
      }),
    );
    expect(code.voteUrl).toContain('/rehearsal/vote/');
    expect((await chair('POST', `/practice${path}/vote`)).body).toEqual({ count: others - 1 });
    // The trainee has two seats, one as a proxy
    const own = await expectOk(trainee<VotingSessionDto>('GET', path));
    expect(own.tickets.map((seat) => seat.votedAt)).toEqual([null, null]);
    for (const seat of own.tickets) {
      const choices = own.ballots.map((ballot) => ({
        ballotId: ballot.id,
        optionId: ballot.options[0]?.id ?? null,
      }));
      await expectOk(
        trainee('POST', `${path}/vote`, { ticketId: seat.id, idempotencyKey: seat.id, choices }),
      );
    }
    await expectOk(chair('POST', `${path}/stop`));
    await expectOk(chair('POST', `${path}/publish-results`));
    const results = await expectOk(trainee<VotingResultsDto>('GET', `${path}/results`));
    expect(results.ballots).toHaveLength(2);

    const file = await chair.raw('GET', `${path}/results/export`);
    expect(file.status).toBe(200);
    expect(file.headers.get('content-disposition')).toContain('filename="REHEARSAL-');

    // The questions of the others
    const agenda = await expectOk(chair<AgendaDto>('GET', '/agenda'));
    const eventId = agenda.event?.id;
    await expectOk(chair('PUT', `/agenda/${eventId}/current`, { itemId: agenda.items[2]?.id }));
    const { topics } = await expectOk(chair<TopicsListDto>('GET', '/topics'));
    const topicId = topics[0]?.id;
    await expectOk(chair('POST', `/topics/${topicId}/open`));
    await expectOk(chair('POST', `/practice/topics/${topicId}/posts`));
    const wall = await expectOk(
      chair<z.infer<typeof PostsListSchema>>('GET', `/topics/${topicId}/posts`),
    );
    expect(wall.posts).toHaveLength(3);

    const minutes = await chair.raw('GET', `/minutes/${eventId}?format=md`);
    expect(minutes.headers.get('content-disposition')).toContain('filename="REHEARSAL-');

    const { activity_log: _after, ...after } = await realRows();
    expect(after).toEqual(before);
    // The real log says that there is a rehearsal, and nothing about what happens in it
    const newest = await bundle.deps.prisma.activityLogEntry.findFirst({
      orderBy: { seq: 'desc' },
    });
    expect(newest?.action).toBe('rehearsal.started');
    expect(bundle.mailTransport.messages).toEqual([]);
    expect(bundle.jobQueue.emailJobs).toEqual([]);
    // Practice votes are not reachable through the real app, and the other way round
    expect((await admin('GET', path)).status).toBe(404);
    expect((await chair('GET', `/voting-sessions/${realVote.id}`)).status).toBe(404);
  });

  it('only lets the practice team decide what the others do', async () => {
    const delegate = await play('practice_avalon');
    const scrutineer = await play('practice_scrutineer');
    const vote = await findVote(delegate, 'Practice change of the Statutes');
    const path = `/practice/voting-sessions/${vote.id}/vote`;
    expect((await delegate('POST', path)).status).toBe(403);
    expect((await scrutineer('POST', path)).status).toBe(409);
  });

  it('shows who is taken, and frees the person when somebody switches', async () => {
    await start();
    const player = await play(null);
    const isTaken = async (id: string) => {
      const { people } = await expectOk(
        player<{ people: PracticePersonDto[] }>('GET', '/practice/people'),
      );
      return people.find((person) => person.id === id)?.isTaken;
    };
    expect(await isTaken('practice_camelot')).toBe(false);
    const delegate = await play('practice_camelot');
    expect(await isTaken('practice_camelot')).toBe(true);
    await delegate('POST', '/practice/enter', { personId: 'practice_moonbase' });
    expect(await isTaken('practice_camelot')).toBe(false);
    expect(await isTaken('practice_moonbase')).toBe(true);
  });

  it('starts over with nothing of the previous practice GA', async () => {
    const chair = await play('practice_chair');
    const first = await findVote(chair, 'Practice budget');
    await expectOk(chair('POST', '/events', { name: 'Left over' }));
    await start();
    expect((await chair('GET', '/auth/me')).status).toBe(401);
    const again = await play('practice_chair');
    expect((await findVote(again, 'Practice budget')).id).not.toBe(first.id);
    const { events } = await expectOk(again<{ events: Array<{ name: string }> }>('GET', '/events'));
    expect(events.map((event) => event.name)).toEqual(['Practice GA']);
  });

  it('opens a planned vote by itself, although a rehearsal has no background jobs', async () => {
    await start();
    const chair = await play('practice_chair');
    const { id } = await findVote(chair, 'Practice budget');
    const plan = { startsAt: inMinutes(5), endsAt: inMinutes(30) };
    await expectOk(chair('PUT', `/voting-sessions/${id}/plan`, plan));
    const client = new pg.Client({ connectionString: rehearsalDatabaseOf(databaseUrl).url });
    await client.connect();
    await client.query('UPDATE voting_sessions SET will_start_at = now() WHERE id = $1', [id]);
    await client.end();
    const status = async () => (await findVote(chair, 'Practice budget')).status;
    await expect.poll(status, { timeout: 20_000, interval: 500 }).toBe('OPEN');
  });

  it('refuses to start twice at the same time', async () => {
    const results = await Promise.all([admin('POST', '/rehearsal'), admin('POST', '/rehearsal')]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
  });

  it('is still there after a restart, unless the tables have changed since', async () => {
    const { startedAt } = await start();
    const { env, logger, prisma, casProvider } = bundle.deps;
    const restarted = () =>
      new RehearsalHost({ env, logger, prisma, casProvider }, createApp, openPlannedVotes);

    const same = restarted();
    await same.resume();
    expect(same.status()).toEqual({ isRunning: true, startedAt });
    await same.closeRunning();

    await bundle.rehearsal.closeRunning();
    const client = new pg.Client({ connectionString: databaseUrl });
    await client.connect();
    const name = pg.escapeIdentifier(rehearsalDatabaseOf(databaseUrl).name);
    await client.query(`COMMENT ON DATABASE ${name} IS 'older-version ${startedAt}'`);
    await client.end();
    const updated = restarted();
    await updated.resume();
    expect(updated.status().isRunning).toBe(false);
    expect(await databaseExists()).toBe(false);
  });

  it('removes the database when it ends', async () => {
    await start();
    expect(await databaseExists()).toBe(true);
    expect((await admin('DELETE', '/rehearsal')).status).toBe(204);
    expect(await databaseExists()).toBe(false);
    expect((await admin('GET', '/rehearsal')).body).toMatchObject({ isRunning: false });
    // Ending it twice does no harm
    expect((await admin('DELETE', '/rehearsal')).status).toBe(204);
  });

  it('checks a policy on every route of the practice GA as well', async () => {
    let inspected: ReturnType<typeof inspectAppRoutePolicies> | undefined;
    const { env, logger, prisma, casProvider } = bundle.deps;
    const host = new RehearsalHost(
      { env, logger, prisma, casProvider },
      (deps) => {
        const created = createApp(deps);
        queueMicrotask(() => {
          inspected = inspectAppRoutePolicies(created.app);
        });
        return created;
      },
      openPlannedVotes,
    );
    await host.start();
    await host.stop();
    expect(inspected?.unprotectedRoutes).toEqual([]);
    expect(inspected?.policyByRoute.has('POST /api/v1/practice/enter')).toBe(true);
    expect(inspected?.policyByRoute.has('POST /api/v1/rehearsal')).toBe(false);
  });
});
