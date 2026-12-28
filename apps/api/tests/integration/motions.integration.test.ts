import type { AgendaChangesDto, AgendaDto, PermissionRoleDto } from '@ga-app/shared';
import { createGaEventRow, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { createOrganisations } from '../setup/delegations.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createVote } from '../setup/voting.js';

type Answer = AgendaDto & { error: { code: string } };

describe('Procedural proposals (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let chair: ApiClient;
  let nl: ApiClient;
  let it_: ApiClient;
  /** Can follow the assembly, but has no right to propose. */
  let guest: ApiClient;
  let path: string;
  let eventId: string;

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
    [chair, nl, it_, guest] = (await Promise.all(
      ['admin', 'delegate_nl', 'delegate_it', 'opp_mgr'].map((id) => apiAs(bundle, id)),
    )) as [ApiClient, ApiClient, ApiClient, ApiClient];
    await expectOk(
      chair<PermissionRoleDto>('POST', '/permission-roles', {
        name: 'Delegates',
        permissions: ['agenda.propose'],
        members: ['delegate_nl', 'delegate_it'],
      }),
    );
    eventId = (await createGaEventRow(pool, { name: 'GA' })).id;
    path = `/agenda/${eventId}`;
    const { items } = await expectOk(
      chair<AgendaDto>('POST', `${path}/items`, { title: 'Budget' }),
    );
    await expectOk(chair('PUT', path, { isPublished: true }));
    await expectOk(chair('PUT', `${path}/current`, { itemId: items[0]?.id }));
  });

  const get = (client: ApiClient) =>
    expectOk(client<AgendaDto>('GET', `/agenda?eventId=${eventId}`));
  const propose = (client: ApiClient, body: object) =>
    client<Answer>('POST', `${path}/motions`, body);
  const set = (id: string, status: string, extra: object = {}) =>
    chair<Answer>('PUT', `${path}/motions/${id}`, { status, ...extra });
  const object = (client: ApiClient, id: string, method = 'PUT') =>
    client<Answer>(method, `${path}/motions/${id}/objection`);
  /** Made by `client` and taken up by the chair. */
  const openMotion = async (client: ApiClient, body: object) => {
    await expectOk(propose(client, body));
    const id = (await get(chair)).motions.waiting.at(-1)?.id ?? '';
    await expectOk(set(id, 'OPEN'));
    return id;
  };

  it('lets confirmed delegates of this event propose, but not others of their national board', async () => {
    const [delegate, colleague] = (await Promise.all(
      ['scrutineer', 'dashboard_mgr'].map((id) => apiAs(bundle, id)),
    )) as [ApiClient, ApiClient];
    await bundle.deps.prisma.user.update({
      where: { id: 'scrutineer' },
      data: { roles: ['national.regularboardmember'] },
    });
    const { NL } = await createOrganisations(bundle, { NL: 'Netherlands' });
    const other = await createGaEventRow(bundle.prismaHandle.pool, { name: 'Another GA' });
    const register = (id: string) =>
      bundle.deps.prisma.delegation.create({
        data: {
          eventId: id,
          organisationId: NL ?? '',
          status: 'SUBMITTED',
          votingDelegateId: 'scrutineer',
          delegates: { create: { userId: 'scrutineer' } },
        },
      });
    const { id } = await register(eventId);
    const setStatus = (status: 'CONFIRMED' | 'RETURNED') =>
      bundle.deps.prisma.delegation.update({ where: { id }, data: { status } });
    const body = { kind: 'HOLD_VOTE' };

    // Not before the team has confirmed it
    expect((await propose(delegate, body)).body.error.code).toBe('NO_RIGHT_TO_PROPOSE');
    await setStatus('CONFIRMED');
    expect((await get(delegate)).canPropose).toBe(true);
    const motionId = await openMotion(delegate, body);

    expect((await get(colleague)).canPropose).toBe(false);
    expect((await propose(colleague, body)).status).toBe(403);
    expect((await object(colleague, motionId)).status).toBe(403);
    // It counts for this event only
    expect(
      (await delegate<Answer>('POST', `/agenda/${other.id}/motions`, body)).body.error.code,
    ).toBe('NO_RIGHT_TO_PROPOSE');

    await setStatus('RETURNED');
    expect((await get(delegate)).canPropose).toBe(false);
    await setStatus('CONFIRMED');
    await bundle.deps.prisma.user.update({
      where: { id: 'scrutineer' },
      data: { isBanned: true },
    });
    expect((await get(delegate)).canPropose).toBe(false);
    expect((await propose(delegate, body)).status).toBe(403);
  });

  it("closes the speakers' list when nobody objects", async () => {
    const id = await openMotion(nl, { kind: 'CLOSE_LIST' });
    expect((await get(it_)).motions.open).toMatchObject({
      id,
      kind: 'CLOSE_LIST',
      isOwn: false,
      needsVote: false,
      majority: { id: 'RELATIVE' },
    });
    const done = await expectOk(set(id, 'ADOPTED'));
    expect(done).toMatchObject({ isListOpen: false, motions: { open: null } });
    expect((await get(guest)).motions.handled).toMatchObject([{ id, status: 'ADOPTED' }]);
    expect((await propose(it_, { kind: 'CLOSE_LIST' })).body.error.code).toBe(
      'SPEAKERS_LIST_CLOSED',
    );
  });

  it('needs a vote after an objection, until that is taken back', async () => {
    const id = await openMotion(nl, { kind: 'CLOSE_LIST' });
    await expectOk(object(it_, id));
    const again = await expectOk(object(it_, id));
    expect(again.motions.open).toMatchObject({
      objectionCount: 1,
      hasObjected: true,
      objectors: [],
    });
    expect((await get(chair)).motions.open?.objectors).toHaveLength(1);
    expect((await set(id, 'ADOPTED')).body.error.code).toBe('MOTION_NEEDS_VOTE');

    await expectOk(object(it_, id, 'DELETE'));
    await expectOk(object(it_, id));
    await expectOk(set(id, 'VOTING'));
    expect((await object(it_, id, 'DELETE')).body.error.code).toBe('MOTION_CHANGED');
    const done = await expectOk(set(id, 'REJECTED'));
    expect(done.isListOpen).toBe(true);
    expect((await set(id, 'ADOPTED')).body.error.code).toBe('MOTION_CHANGED');
  });

  it('does not reject anything without a vote', async () => {
    const id = await openMotion(nl, { kind: 'HOLD_VOTE' });
    expect((await set(id, 'REJECTED')).body.error.code).toBe('MOTION_NEEDS_VOTE');
  });

  it('shows a proposal to exclude somebody to the chair only, and always votes on it', async () => {
    expect((await propose(nl, { kind: 'EXCLUDE' })).status).toBe(400);
    await expectOk(propose(nl, { kind: 'EXCLUDE', text: 'Sam, for shouting' }));
    const [motion] = (await get(chair)).motions.waiting;
    const id = motion?.id ?? '';
    expect(motion).toMatchObject({ text: 'Sam, for shouting', majority: { id: 'TWO_THIRDS' } });
    expect(motion?.name).toBeTruthy();
    expect((await get(nl)).motions.waiting).toHaveLength(1);
    expect((await get(it_)).motions.waiting).toEqual([]);
    expect((await object(it_, id)).body.error.code).toBe('MOTION_NOT_FOUND');

    await expectOk(set(id, 'OPEN'));
    // The assembly has to know what it is about, but not who asked for it.
    expect((await get(it_)).motions.open).toMatchObject({
      text: 'Sam, for shouting',
      user: null,
      name: null,
    });
    expect((await set(id, 'ADOPTED')).body.error.code).toBe('MOTION_NEEDS_VOTE');
    await expectOk(set(id, 'VOTING'));
    await expectOk(set(id, 'ADOPTED'));
    expect((await get(it_)).motions).toEqual({ open: null, waiting: [], handled: [] });
    expect((await get(chair)).motions.handled).toHaveLength(1);
  });

  it('hears one at a time, in the order the chair chooses', async () => {
    await expectOk(propose(nl, { kind: 'HOLD_VOTE' }));
    await expectOk(propose(it_, { kind: 'SECRET_VOTE' }));
    expect((await propose(nl, { kind: 'SECRET_VOTE' })).body.error.code).toBe(
      'MOTION_ALREADY_WAITING',
    );
    const [first, second] = (await get(chair)).motions.waiting.map((motion) => motion.id);
    await expectOk(set(second ?? '', 'OPEN'));
    expect((await set(first ?? '', 'OPEN')).body.error.code).toBe('OTHER_MOTION_OPEN');
    await expectOk(set(second ?? '', 'DISMISSED'));
    const after = await expectOk(set(first ?? '', 'OPEN'));
    // What the chair did not admit is not a decision of the assembly.
    expect(after.motions).toMatchObject({ open: { id: first }, waiting: [], handled: [] });
  });

  it('is only for people with the right to propose, and only the chair enters others', async () => {
    expect((await propose(guest, { kind: 'HOLD_VOTE' })).status).toBe(403);
    expect((await get(guest)).canPropose).toBe(false);
    expect((await get(nl)).canPropose).toBe(true);
    expect((await propose(nl, { kind: 'HOLD_VOTE', name: 'A friend' })).status).toBe(403);
    await expectOk(propose(chair, { kind: 'HOLD_VOTE', name: 'Somebody in the room' }));
    expect((await get(nl)).motions.waiting[0]?.name).toBe('Somebody in the room');
  });

  it('can be withdrawn by whoever made it, until the vote', async () => {
    const id = await openMotion(nl, { kind: 'HOLD_VOTE' });
    const withdraw = (client: ApiClient) => client<Answer>('DELETE', `${path}/motions/${id}`);
    expect((await object(nl, id)).body.error.code).toBe('OWN_MOTION');
    expect((await withdraw(it_)).status).toBe(403);
    await expectOk(set(id, 'VOTING'));
    expect((await withdraw(nl)).body.error.code).toBe('MOTION_CHANGED');
  });

  it('stops the speaking time while it is heard', async () => {
    const asked = await expectOk(chair<AgendaDto>('POST', `${path}/speakers`, { name: 'Guest' }));
    await expectOk(chair('POST', `${path}/speakers/${asked.waiting[0]?.id}/call`));
    const id = await openMotion(nl, { kind: 'HOLD_VOTE' });
    // As if the speaker had 30 seconds, and the proposal then took a minute.
    const now = Date.now();
    const { prisma } = bundle.deps;
    await prisma.speakerRequest.updateMany({ data: { calledAt: new Date(now - 90_000) } });
    await prisma.motion.update({ where: { id }, data: { openedAt: new Date(now - 60_000) } });

    const { speaking } = await expectOk(set(id, 'ADOPTED'));
    const spoken = Date.now() - new Date(speaking?.calledAt ?? 0).getTime();
    expect(spoken).toBeGreaterThanOrEqual(29_000);
    expect(spoken).toBeLessThan(45_000);
  });

  it('links to the vote that decides on it', async () => {
    const vote = await createVote(chair, { type: 'FORM_PUBLIC', start: false });
    const id = await openMotion(nl, { kind: 'SECRET_VOTE' });
    expect((await set(id, 'VOTING', { votingSessionId: 'missing' })).body.error.code).toBe(
      'LINK_NOT_FOUND',
    );
    await expectOk(set(id, 'VOTING', { votingSessionId: vote.id }));
    expect((await get(it_)).motions.open?.votingSession).toEqual({ id: vote.id, name: vote.name });
  });

  it('enforces secret votes for EXCLUDE motions and public votes for SECRET_VOTE motions', async () => {
    const [secretVote, publicVote, immediateVote] = await Promise.all([
      createVote(chair, { type: 'FORM_SECRET', start: false }),
      createVote(chair, { type: 'FORM_PUBLIC', start: false }),
      createVote(chair, { type: 'IMMEDIATE', start: false }),
    ]);

    const excludeId = await openMotion(nl, { kind: 'EXCLUDE', text: 'Sam, for disruption' });
    const badPublic = await set(excludeId, 'VOTING', { votingSessionId: publicVote.id });
    expect([badPublic.status, badPublic.body.error.code]).toEqual([400, 'WRONG_SESSION_TYPE']);
    const badImmediate = await set(excludeId, 'VOTING', { votingSessionId: immediateVote.id });
    expect([badImmediate.status, badImmediate.body.error.code]).toEqual([
      400,
      'WRONG_SESSION_TYPE',
    ]);
    await expectOk(set(excludeId, 'VOTING', { votingSessionId: secretVote.id }));
    await expectOk(set(excludeId, 'DISMISSED'));

    const secretReqId = await openMotion(it_, { kind: 'SECRET_VOTE' });
    const badSecret = await set(secretReqId, 'VOTING', { votingSessionId: secretVote.id });
    expect([badSecret.status, badSecret.body.error.code]).toEqual([400, 'WRONG_SESSION_TYPE']);
    await expectOk(set(secretReqId, 'VOTING', { votingSessionId: publicVote.id }));
  });

  it('keeps the agenda as it was before each change that the assembly adopted', async () => {
    const changes = async (client: ApiClient) =>
      (await expectOk(client<AgendaChangesDto>('GET', `${path}/changes`))).changes;
    const titles = (items: { title: string }[]) => items.map((item) => item.title);
    const add = (title: string) => expectOk(chair('POST', `${path}/items`, { title }));
    const body = (text: string) => ({ kind: 'CHANGE_AGENDA', text });

    // The chair prepares the new agenda while people vote on it
    const first = await openMotion(nl, body('Add a break'));
    await add('Break');
    // The text of a proposal is not copied before the decision, because the copy stays
    expect((await bundle.deps.prisma.agendaChange.findFirstOrThrow()).reason).toBeNull();
    expect((await get(guest)).wasChanged).toBe(false);
    expect(await changes(guest)).toEqual([]);
    await expectOk(set(first, 'ADOPTED'));
    expect((await get(guest)).wasChanged).toBe(true);

    // What the assembly does not adopt leaves no trace, and neither does another kind
    const rejected = await openMotion(nl, body('Skip the budget'));
    await expectOk(set(rejected, 'VOTING'));
    await expectOk(set(rejected, 'REJECTED'));
    const withdrawn = await openMotion(nl, body('Go home'));
    await expectOk(nl('DELETE', `${path}/motions/${withdrawn}`));
    await expectOk(set(await openMotion(nl, { kind: 'HOLD_VOTE' }), 'ADOPTED'));
    expect(await bundle.deps.prisma.agendaChange.count()).toBe(1);

    const second = await openMotion(it_, body('Add a party'));
    await expectOk(set(second, 'ADOPTED'));
    await add('Party');
    const all = await changes(guest);
    expect(all.map((change) => change.reason)).toEqual(['Add a party', 'Add a break']);
    expect(all.map((change) => [titles(change.before), titles(change.after)])).toEqual([
      [
        ['Budget', 'Break'],
        ['Budget', 'Break', 'Party'],
      ],
      [['Budget'], ['Budget', 'Break']],
    ]);

    // The history does not disappear with the person who asked for the change
    await bundle.deps.prisma.motion.deleteMany({ where: { id: first } });
    expect(await changes(guest)).toHaveLength(2);

    await expectOk(chair('PUT', path, { isPublished: false }));
    expect(await changes(guest)).toEqual([]);
    expect((await get(guest)).wasChanged).toBe(false);
    expect(await changes(chair)).toHaveLength(2);
  });
});
