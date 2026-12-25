import type { ActivityListDto, VotingSessionDto } from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { realtimeChannels } from '../../src/core/realtime/hub.js';
import { openPlannedVotes } from '../../src/features/voting/planned-opening.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { choicesFor, createVote, inMinutes, seatOf } from '../setup/voting.js';

const SEATS = [
  { voterIdentifier: 'NL', label: 'ESN Netherlands', holderUserId: 'delegate_nl' },
  { voterIdentifier: 'IT', label: 'ESN Italy', holderUserId: 'delegate_it' },
];

describe('Votes that open and close by themselves (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let nl: ApiClient;

  beforeAll(async () => {
    bundle = await createTestAppBundle(process.env.TEST_DATABASE_URL ?? '');
  });

  afterAll(async () => {
    await bundle.cleanup();
  });

  beforeEach(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
    [admin, nl] = await Promise.all([apiAs(bundle, 'admin'), apiAs(bundle, 'delegate_nl')]);
  });

  const path = (id: string) => `/voting-sessions/${id}`;
  const get = (client: ApiClient, id: string) =>
    expectOk(client<VotingSessionDto>('GET', path(id)));
  const plan = (id: string, startsAt = inMinutes(60), endsAt = inMinutes(90), more = {}) =>
    admin<{ error: { code: string } }>('PUT', `${path(id)}/plan`, { startsAt, endsAt, ...more });
  /** As if the chosen moment has come. */
  const letTimePass = (id: string, willEndAt = inMinutes(30), secondsLate = 1) =>
    bundle.prismaHandle.prisma.votingSession.update({
      where: { id },
      data: { willStartAt: new Date(Date.now() - secondsLate * 1000), willEndAt },
    });
  const notified = async (event: string) =>
    (
      await bundle.prismaHandle.prisma.notification.findMany({
        where: { event },
        orderBy: { userId: 'asc' },
      })
    ).map(({ userId }) => userId);

  it('opens at the planned moment with everything that starting by hand records', async () => {
    const vote = await createVote(admin, { seats: SEATS, start: false });
    const [startsAt, endsAt] = [inMinutes(60), inMinutes(90)];
    await expectOk(plan(vote.id, startsAt, endsAt));
    expect(await get(nl, vote.id)).toMatchObject({
      status: 'READY',
      startsAt: null,
      plannedOpening: { startsAt, endsAt, sendOpenEmail: false },
    });

    await openPlannedVotes(bundle.deps);
    expect((await get(nl, vote.id)).status).toBe('READY');

    const willEndAt = inMinutes(30);
    await letTimePass(vote.id, willEndAt);
    await openPlannedVotes(bundle.deps);
    const open = await get(nl, vote.id);
    expect(open).toMatchObject({ status: 'OPEN', endsAt: willEndAt, plannedOpening: null });
    expect(open.timezone).toBeTruthy();
    const row = await bundle.prismaHandle.prisma.votingSession.findUniqueOrThrow({
      where: { id: vote.id },
    });
    expect(row.appliedMajorityRules).not.toBeNull();
    expect(await notified('voting.opened')).toEqual(['delegate_it', 'delegate_nl']);
    const cast = await nl('POST', `${path(vote.id)}/vote`, {
      ticketId: seatOf(open, 'NL'),
      idempotencyKey: 'planned-key',
      choices: choicesFor(open, 0),
    });
    expect(cast.status).toBe(200);
    const log = await expectOk(admin<ActivityListDto>('GET', '/activity'));
    expect(log.entries).toContainEqual(
      expect.objectContaining({ action: 'voting.startedAsPlanned' }),
    );
  });

  it('opens and announces a vote once when two processes look at the same time', async () => {
    const vote = await createVote(admin, { seats: SEATS, start: false });
    await letTimePass(vote.id);
    await Promise.all([openPlannedVotes(bundle.deps), openPlannedVotes(bundle.deps)]);
    await openPlannedVotes(bundle.deps);
    expect(await notified('voting.opened')).toEqual(['delegate_it', 'delegate_nl']);
  });

  it('keeps a draft and its plan to itself until the vote opens', async () => {
    const heard: string[] = [];
    const unsubscribe = bundle.deps.realtime.subscribe(realtimeChannels.user('delegate_nl'), {
      send: (event) => {
        heard.push(event);
      },
      close: () => undefined,
    });
    const vote = await createVote(admin, { seats: SEATS, start: false });
    await expectOk(admin('PUT', path(vote.id), { publishedSince: null }));
    heard.length = 0;

    await expectOk(plan(vote.id));
    await expectOk(
      admin('POST', `${path(vote.id)}/tickets/${seatOf(vote, 'IT')}/reassign`, {
        newHolderUserId: 'delegate_nl',
      }),
    );
    expect(heard).toEqual([]);
    expect((await nl('GET', path(vote.id))).status).toBe(404);
    expect(JSON.stringify((await nl('GET', '/voting-sessions')).body)).not.toContain(vote.name);
    expect(JSON.stringify((await nl('GET', '/notifications')).body)).not.toContain(vote.name);

    await letTimePass(vote.id);
    await openPlannedVotes(bundle.deps);
    unsubscribe();
    expect(await get(nl, vote.id)).toMatchObject({ status: 'OPEN' });
    expect(heard).toContain('voting.session.started');
  });

  it.each([
    ['has no voters', [], inMinutes(30), 1],
    ['should have closed while the server was down', SEATS, inMinutes(-10), 3600],
  ])(
    'stays closed and warns the people who run it when a vote %s',
    async (_, seats, endsAt, late) => {
      const vote = await createVote(admin, {
        seats,
        scrutineers: ['delegate_it'],
        start: false,
      });
      await letTimePass(vote.id, endsAt, late);
      await openPlannedVotes(bundle.deps);
      await openPlannedVotes(bundle.deps);
      expect(await get(admin, vote.id)).toMatchObject({ status: 'READY', plannedOpening: null });
      expect(await notified('voting.notOpened')).toEqual(['admin', 'delegate_it']);
      expect(await notified('voting.opened')).toEqual([]);
    },
  );

  it('needs the right to publish for a draft, and tells whoever planned it that it did not open', async () => {
    const role = await expectOk(
      admin<{ id: string }>('POST', '/permission-roles', {
        name: 'Runs votes',
        permissions: ['voting.run'],
        esnRoles: [],
        members: ['delegate_nl'],
      }),
    );
    expect(role.id).toBeTruthy();
    const vote = await createVote(admin, { start: false });
    const times = { startsAt: inMinutes(60), endsAt: inMinutes(90) };
    const planAs = () => nl('PUT', `${path(vote.id)}/plan`, times);
    await expectOk(admin('PUT', path(vote.id), { publishedSince: null }));
    expect((await planAs()).status).toBe(403);
    await expectOk(admin('PUT', path(vote.id), { publishedSince: inMinutes(30) }));
    await expectOk(planAs());

    await letTimePass(vote.id);
    await openPlannedVotes(bundle.deps);
    expect(await notified('voting.notOpened')).toEqual(['admin', 'delegate_nl']);
  });

  it('also tells the GA Chairing Team, who are administrators without being added by name', async () => {
    await bundle.prismaHandle.prisma.user.update({
      where: { id: 'ga_secretary' },
      data: { lastLoginAt: new Date() },
    });
    const vote = await createVote(admin, { start: false });
    await letTimePass(vote.id);
    await openPlannedVotes(bundle.deps);
    expect(await notified('voting.notOpened')).toEqual(['admin', 'ga_secretary']);
  });

  it('opens nothing while voting is switched off', async () => {
    const vote = await createVote(admin, { seats: SEATS, start: false });
    await letTimePass(vote.id);
    const switchVoting = (hideVoting: boolean) =>
      bundle.prismaHandle.prisma.appConfiguration.update({
        where: { id: 1 },
        data: { hideVoting },
      });
    await switchVoting(true);
    await openPlannedVotes(bundle.deps);
    await switchVoting(false);
    expect(await get(admin, vote.id)).toMatchObject({ status: 'READY' });
    await openPlannedVotes(bundle.deps);
    expect(await get(admin, vote.id)).toMatchObject({ status: 'OPEN' });
  });

  it('opens late but still in time after the server was down', async () => {
    const vote = await createVote(admin, { seats: SEATS, start: false });
    await letTimePass(vote.id, inMinutes(20), 600);
    await openPlannedVotes(bundle.deps);
    expect(await get(nl, vote.id)).toMatchObject({ status: 'OPEN' });
  });

  it('forgets the plan when somebody cancels it, starts by hand or archives the vote', async () => {
    const vote = await createVote(admin, { seats: SEATS, start: false });
    for (const act of [
      () => admin('DELETE', `${path(vote.id)}/plan`),
      async () => {
        await expectOk(admin('POST', `${path(vote.id)}/archive`));
        return admin('POST', `${path(vote.id)}/unarchive`);
      },
      () => admin('POST', `${path(vote.id)}/start`, { endsAt: inMinutes(30) }),
    ]) {
      await expectOk(plan(vote.id));
      await expectOk(act());
      expect((await get(admin, vote.id)).plannedOpening).toBeNull();
    }
    expect((await plan(vote.id)).body.error.code).toBe('SESSION_ALREADY_STARTED');
  });

  it('refuses a plan in the past, one that is too short, and one for a show of hands', async () => {
    const vote = await createVote(admin, { start: false });
    expect((await plan(vote.id, inMinutes(-1))).body.error.code).toBe('OPENING_IN_PAST');
    expect((await plan(vote.id, inMinutes(60), inMinutes(61))).body.error.code).toBe(
      'SESSION_TOO_SHORT',
    );
    const hands = await createVote(admin, { type: 'IMMEDIATE', start: false });
    expect((await plan(hands.id)).body.error.code).toBe('WRONG_SESSION_TYPE');
    const planned = await nl('PUT', `${path(vote.id)}/plan`, {
      startsAt: inMinutes(60),
      endsAt: inMinutes(90),
    });
    expect(planned.status).toBe(403);
  });
});
