import type {
  EarlyEndDto,
  GuestCodeDto,
  HolderCandidateDto,
  Majority,
  PendingVotesDto,
  QuorumDto,
  RollCallQrTokenDto,
  SeatListDto,
  VoteReceiptDto,
  VotingResultsDto,
  VotingSessionDto,
  VotingTicketDto,
} from '@ga-app/shared';
import {
  createGaEventRow,
  createUserRow,
  resetDatabase,
  seedBaseFixtures,
} from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { completeLogin } from '../../src/core/auth/service.js';
import { realtimeChannels } from '../../src/core/realtime/hub.js';
import { eraseVoteTrails } from '../../src/features/voting/vote-trails.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { createOrganisations } from '../setup/delegations.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { choicesFor, createVote, inMinutes, readCheckInCode, seatOf } from '../setup/voting.js';

interface QuorumBody {
  quorum: QuorumDto | null;
}

interface ErrorBody {
  error: { code: string };
}

describe('Voting (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let nl: ApiClient;
  let it_: ApiClient;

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
    [admin, nl, it_] = await Promise.all([
      apiAs(bundle, 'admin'),
      apiAs(bundle, 'delegate_nl'),
      apiAs(bundle, 'delegate_it'),
    ]);
  });

  const SEATS = [
    { voterIdentifier: 'NL', label: 'ESN Netherlands', holderUserId: 'delegate_nl', weight: 3 },
    { voterIdentifier: 'IT', label: 'ESN Italy', holderUserId: 'delegate_it', weight: 2 },
  ];

  const vote = (
    client: ApiClient,
    session: VotingSessionDto,
    seat: string,
    option: number,
    idempotencyKey = `${seat}-key`,
  ) =>
    client<VoteReceiptDto & ErrorBody>('POST', `/voting-sessions/${session.id}/vote`, {
      ticketId: seatOf(session, seat),
      idempotencyKey,
      choices: choicesFor(session, option),
    });

  const closeAndCount = async (session: VotingSessionDto) => {
    await admin('POST', `/voting-sessions/${session.id}/stop`);
    const { status, body } = await admin<VotingResultsDto>(
      'GET',
      `/voting-sessions/${session.id}/results`,
    );
    expect(status).toBe(200);
    return body;
  };

  describe('the majority of a question', () => {
    // From when organisations could describe their own.
    const unanimous: Majority = {
      id: 'unanimous',
      name: 'Unanimous',
      needed: { numerator: 1, denominator: 1 },
      isInclusive: true,
      countedOver: 'ALL_VOTES',
    };
    const get = async (path: string) => expectOk(admin<VotingSessionDto>('GET', path));

    it('is one of the list, and an older vote keeps its own', async () => {
      const prepared = await createVote(admin, { seats: SEATS, isWeighted: true, start: false });
      expect(
        await admin<ErrorBody>('PUT', `/voting-sessions/${prepared.id}/ballots`, {
          ballots: [{ text: 'Merge?', majorityType: 'unanimous', options: ['Yes', 'No'] }],
        }),
      ).toMatchObject({ status: 400, body: { error: { code: 'UNKNOWN_MAJORITY' } } });

      await bundle.deps.prisma.votingBallot.updateMany({
        where: { sessionId: prepared.id },
        data: { majority: unanimous },
      });
      const copy = await expectOk(
        admin<VotingSessionDto>('POST', `/voting-sessions/${prepared.id}/duplicate`),
      );
      expect((await get(`/voting-sessions/${copy.id}`)).ballots[0]?.majority).toEqual(unanimous);
      await expectOk(
        admin('POST', `/voting-sessions/${prepared.id}/start`, { endsAt: inMinutes(30) }),
      );
      const open = await get(`/voting-sessions/${prepared.id}`);
      await vote(nl, open, 'NL', 0);
      expect((await closeAndCount(open)).ballots[0]).toMatchObject({
        majority: unanimous,
        winnerOptionId: null,
        validWeight: 3,
        absentWeight: 2,
      });
    });
  });

  describe('INVARIANT: one seat, one vote', () => {
    it('counts 50 simultaneous votes for one seat exactly once', async () => {
      const session = await createVote(admin, { seats: SEATS, isWeighted: true });

      const responses = await Promise.all(
        Array.from({ length: 50 }, (_, i) => vote(nl, session, 'NL', i % 2, `attempt-${i}`)),
      );

      expect(responses.filter((res) => res.status === 200)).toHaveLength(1);
      expect(
        responses.filter((res) => res.status === 409 && res.body.error.code === 'ALREADY_VOTED'),
      ).toHaveLength(49);
      const results = await closeAndCount(session);
      expect(results.castWeight).toBe(3);
      expect(results.ballots[0]?.castWeight).toBe(3);
    });

    it('returns the same receipt when a phone retries with the same key', async () => {
      const session = await createVote(admin, { seats: SEATS });
      const responses = await Promise.all(
        Array.from({ length: 5 }, () => vote(nl, session, 'NL', 0, 'same-key')),
      );
      expect(responses.map((res) => res.status)).toEqual([200, 200, 200, 200, 200]);
      expect(new Set(responses.map((res) => res.body.votedAt)).size).toBe(1);
      expect((await closeAndCount(session)).ballots[0]?.castWeight).toBe(1);
    });

    it('counts every seat when 50 delegates vote at the same time', async () => {
      const delegates = Array.from({ length: 50 }, (_, i) => `voter_${i}`);
      await Promise.all(delegates.map((id) => createUserRow(bundle.prismaHandle.pool, { id })));
      const session = await createVote(admin, {
        seats: delegates.map((id) => ({ voterIdentifier: id, label: id, holderUserId: id })),
      });
      const responses = await Promise.all(
        delegates.map(async (id, i) =>
          vote(await apiAs(bundle, id), session, id, i % 5 === 0 ? -1 : i % 2),
        ),
      );
      expect(responses.every((res) => res.status === 200)).toBe(true);

      const ballot = (await closeAndCount(session)).ballots[0];
      expect(ballot).toMatchObject({ castWeight: 50, abstainWeight: 10, absentWeight: 0 });
      expect(ballot?.options.map((option) => option.weight)).toEqual([20, 20]);
    });

    it('refuses votes before the start, after the end and for a seat of somebody else', async () => {
      const notStarted = await createVote(admin, { seats: SEATS, start: false });
      expect((await vote(nl, notStarted, 'NL', 0)).body.error.code).toBe('VOTING_NOT_STARTED');

      const open = await createVote(admin, { seats: SEATS });
      const stolen = await vote(nl, open, 'IT', 0);
      expect([stolen.status, stolen.body.error.code]).toEqual([403, 'NOT_SEAT_HOLDER']);

      // Past the end time, even though nobody pressed stop.
      await bundle.deps.prisma.votingSession.update({
        where: { id: open.id },
        data: { endsAt: new Date(Date.now() - 1) },
      });
      expect((await vote(nl, open, 'NL', 0)).body.error.code).toBe('VOTING_CLOSED');
    });

    it('records nothing when one of the choices is invalid', async () => {
      const session = await createVote(admin, { seats: SEATS });
      const res = await nl<ErrorBody>('POST', `/voting-sessions/${session.id}/vote`, {
        ticketId: seatOf(session, 'NL'),
        idempotencyKey: 'k',
        choices: [{ ballotId: session.ballots[0]?.id, optionId: 'not-an-option' }],
      });
      expect(res.status).toBe(400);
      expect((await vote(nl, session, 'NL', 0)).status).toBe(200);
    });
  });

  describe('INVARIANT: a secret vote stays secret', () => {
    it('stores and returns no link between a seat and its choice', async () => {
      const session = await createVote(admin, { type: 'FORM_SECRET', seats: SEATS });
      const chosen = session.ballots[0]?.options[0]?.id ?? '';
      const receipt = await vote(nl, session, 'NL', 0);
      expect(JSON.stringify(receipt.body)).not.toContain(chosen);

      const { prisma } = bundle.deps;
      expect(await prisma.vote.count({ where: { ticketId: { not: null } } })).toBe(0);
      const ticket = await prisma.votingTicket.findUniqueOrThrow({
        where: { id: seatOf(session, 'NL') },
      });
      expect(JSON.stringify(ticket)).not.toContain(chosen);

      const results = await closeAndCount(session);
      expect(results.ballots[0]?.options[0]).not.toHaveProperty('voters');
      expect(results.ballots[0]).not.toHaveProperty('abstainVoters');
    });

    describe('in the traces PostgreSQL keeps by itself', () => {
      /** Seats whose choice can be looked up, by the transaction that wrote both rows. */
      const linkedSeats = async (rows: string): Promise<string[]> => {
        const { rows: seats } = await bundle.prismaHandle.pool.query<{ label: string }>(
          `SELECT DISTINCT seat.label FROM voting_tickets seat
           JOIN (${rows}) result ON result.stamp = seat.xmin::text ORDER BY 1`,
        );
        return seats.map((seat) => seat.label);
      };
      const currentRows = 'SELECT xmin::text AS stamp FROM votes';
      const allRowsOnDisk = `SELECT t_xmin::text AS stamp
        FROM generate_series(0, pg_relation_size('votes') / 8192 - 1) page,
             heap_page_items(get_raw_page('votes', page::int))`;

      beforeAll(async () => {
        await bundle.prismaHandle.pool.query('CREATE EXTENSION IF NOT EXISTS pageinspect');
      });
      afterAll(async () => {
        await bundle.prismaHandle.pool.query('DROP EXTENSION pageinspect');
      });

      it('leaves nothing after the vote that links a seat to its choice', async () => {
        const session = await createVote(admin, { seats: SEATS, isWeighted: true });
        await vote(nl, session, 'NL', 0);
        await vote(it_, session, 'IT', 0);
        // Without this, the checks below could pass because they look in the wrong place.
        expect(await linkedSeats(currentRows)).toEqual(['ESN Italy']);
        expect(await linkedSeats(allRowsOnDisk)).toEqual(['ESN Italy', 'ESN Netherlands']);

        const before = await closeAndCount(session);
        await eraseVoteTrails(bundle.deps);

        expect(await linkedSeats(currentRows)).toEqual([]);
        expect(await linkedSeats(allRowsOnDisk)).toEqual([]);
        const after = await admin('GET', `/voting-sessions/${session.id}/results`);
        expect(after.body).toEqual(before);
      });

      it('waits for the end of the vote, and then also covers one that nobody stopped', async () => {
        const session = await createVote(admin, { seats: SEATS });
        await vote(nl, session, 'NL', 0);
        const isErased = async () => {
          const row = await bundle.deps.prisma.votingSession.findUniqueOrThrow({
            where: { id: session.id },
          });
          return row.trailErasedAt !== null;
        };

        await eraseVoteTrails(bundle.deps);
        expect(await isErased()).toBe(false);
        expect((await vote(it_, session, 'IT', 1)).status).toBe(200);

        await eraseVoteTrails(bundle.deps, new Date(inMinutes(31)));
        expect(await isErased()).toBe(true);
        expect(await linkedSeats(allRowsOnDisk)).toEqual([]);
      });

      it('leaves nothing of a vote that is deleted right after it was stopped', async () => {
        const session = await createVote(admin, { seats: SEATS });
        await vote(nl, session, 'NL', 0);
        await vote(it_, session, 'IT', 0);
        const { pool } = bundle.prismaHandle;
        const seats = await pool.query('SELECT xmin::text AS stamp FROM voting_tickets');
        const seatStamps = seats.rows.map(({ stamp }) => stamp);
        const stampsOnDisk = async () => (await pool.query(allRowsOnDisk)).rows.map((r) => r.stamp);
        expect(await stampsOnDisk()).toEqual(expect.arrayContaining(seatStamps));

        await expectOk(admin('POST', `/voting-sessions/${session.id}/stop`));
        expect((await admin('DELETE', `/voting-sessions/${session.id}`)).status).toBe(204);
        expect((await stampsOnDisk()).filter((stamp) => seatStamps.includes(stamp))).toEqual([]);
      });

      it('leaves nothing either while something else in the database takes long', async () => {
        const session = await createVote(admin, { seats: SEATS });
        const other = await bundle.prismaHandle.pool.connect();
        try {
          // PostgreSQL keeps old rows that this transaction might still ask for.
          await other.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
          await other.query('SELECT * FROM categories');
          await vote(nl, session, 'NL', 0);
          await vote(it_, session, 'IT', 0);
          const before = await closeAndCount(session);
          await eraseVoteTrails(bundle.deps);

          expect(await linkedSeats(allRowsOnDisk)).toEqual([]);
          const after = await admin('GET', `/voting-sessions/${session.id}/results`);
          expect(after.body).toEqual(before);
        } finally {
          await other.query('ROLLBACK');
          other.release();
        }
      });

      it('tries again when a backup is reading the table', async () => {
        const session = await createVote(admin, { seats: SEATS });
        await vote(nl, session, 'NL', 0);
        await closeAndCount(session);
        const backup = await bundle.prismaHandle.pool.connect();
        try {
          await backup.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
          await backup.query('SELECT * FROM votes');
          await eraseVoteTrails(bundle.deps);
          expect(await linkedSeats(allRowsOnDisk)).toEqual(['ESN Netherlands']);
        } finally {
          await backup.query('ROLLBACK');
          backup.release();
        }
        await eraseVoteTrails(bundle.deps);
        expect(await linkedSeats(allRowsOnDisk)).toEqual([]);
      });
    });

    it('does not delete a vote while it is open', async () => {
      const { id } = await createVote(admin, { seats: SEATS });
      const path = `/voting-sessions/${id}`;
      const refused = await admin<ErrorBody>('DELETE', path);
      expect([refused.status, refused.body.error.code]).toEqual([409, 'SESSION_ACTIVE']);
      await expectOk(admin('POST', `${path}/stop`));
      expect((await admin('DELETE', path)).status).toBe(204);
      expect((await admin('DELETE', path)).status).toBe(404);
    });

    it('does not reveal interim results to anybody, administrators included', async () => {
      const session = await createVote(admin, { seats: SEATS });
      await vote(nl, session, 'NL', 0);
      const interim = await admin('GET', `/voting-sessions/${session.id}/results`);
      expect(interim.status).toBe(409);
    });

    it('shows members the results only after publication, and seats by name in a public vote', async () => {
      const session = await createVote(admin, { type: 'FORM_PUBLIC', seats: SEATS });
      await vote(nl, session, 'NL', 0);
      await vote(it_, session, 'IT', -1);
      await admin('POST', `/voting-sessions/${session.id}/stop`);

      const path = `/voting-sessions/${session.id}/results`;
      expect((await nl('GET', path)).status).toBe(403);
      await admin('POST', `/voting-sessions/${session.id}/publish-results`);
      const { status, body } = await nl<VotingResultsDto>('GET', path);
      expect(status).toBe(200);
      expect(body.ballots[0]?.options[0]?.voters).toEqual(['ESN Netherlands']);
      expect(body.ballots[0]?.abstainVoters).toEqual(['ESN Italy']);
    });

    it('shows a delegate only their own seats', async () => {
      const session = await createVote(admin, { seats: SEATS });
      const { body } = await nl<VotingSessionDto>('GET', `/voting-sessions/${session.id}`);
      expect(body.tickets.map((seat) => seat.voterIdentifier)).toEqual(['NL']);
    });
  });

  describe('scrutineers and seat holders', () => {
    it('finds a holder by country, because people represent their National Organisation', async () => {
      await bundle.deps.prisma.user.update({
        where: { id: 'delegate_it' },
        data: { lastLoginAt: new Date() },
      });
      const { body } = await admin<{ users: HolderCandidateDto[] }>(
        'GET',
        '/seat-lists/holder-candidates?q=italy',
      );
      expect(body.users).toContainEqual({
        id: 'delegate_it',
        name: 'Marco Delegate',
        section: 'ESN Roma',
        country: 'Italy',
      });
    });

    it('tells the others of a National Organisation who votes for it, but not whether they voted', async () => {
      await createOrganisations(bundle, { NL: 'Netherlands', IT: 'Italy', DE: 'Germany' });
      const session = await createVote(admin, {
        seats: [...SEATS, { voterIdentifier: 'DE', label: 'ESN Germany', holderUserId: null }],
      });
      const path = `/voting-sessions/${session.id}`;
      const colleague = await apiAs(bundle, 'dashboard_mgr');
      const seen = async (client: ApiClient) => (await client<VotingSessionDto>('GET', path)).body;

      const before = await seen(colleague);
      expect(before.tickets).toEqual([]);
      expect(before.countryVoter).toEqual({ seat: 'ESN Netherlands', name: 'Nora Delegate' });
      expect((await vote(nl, await seen(nl), 'NL', 0)).status).toBe(200);
      expect(await seen(colleague)).toEqual(before);

      // The holder already sees their own seat, and nobody hears about another country
      expect((await seen(nl)).countryVoter).toBeNull();
      expect((await seen(await apiAs(bundle, 'banned_user'))).countryVoter).toBeNull();
      expect((await seen(await apiAs(bundle, 'restricted_user'))).countryVoter).toEqual({
        seat: 'ESN Germany',
        name: null,
      });

      await admin('POST', `${path}/stop`);
      expect((await seen(colleague)).countryVoter).toBeNull();
    });

    it('does not call a seat free that was given to an e-mail address', async () => {
      await createOrganisations(bundle, { NL: 'Netherlands' });
      const session = await createVote(admin, {
        seats: [{ voterIdentifier: 'NL', label: 'Netherlands', holderEmail: 'new@esn.nl' }],
      });
      const colleague = await apiAs(bundle, 'dashboard_mgr');
      const { body } = await colleague<VotingSessionDto>('GET', `/voting-sessions/${session.id}`);
      expect(body.countryVoter).toBeNull();
    });

    it('moves the vote to the new holder and records who changed it', async () => {
      const session = await createVote(admin, { seats: SEATS });
      const seat = seatOf(session, 'NL');
      const path = `/seat-lists/${session.id}/seats/${seat}`;
      const res = await admin<VotingTicketDto>('PUT', `${path}/holder`, {
        newHolderUserId: 'delegate_it',
        reason: 'Delegate left',
      });
      expect(res.body.holderUserId).toBe('delegate_it');

      expect((await vote(nl, session, 'NL', 0)).status).toBe(403);
      expect((await vote(it_, session, 'NL', 0)).status).toBe(200);
      const history = await admin('GET', `${path}/history`);
      expect(history.body).toMatchObject({
        changes: [
          {
            previousHolderUserId: 'delegate_nl',
            newHolderUserId: 'delegate_it',
            changedByUserId: 'admin',
            reason: 'Delegate left',
          },
        ],
      });

      const afterVote = await admin('PUT', `${path}/holder`, { newHolderUserId: 'admin' });
      expect(afterVote.status).toBe(409);
    });

    it('locks ballots and voters once voting has started', async () => {
      const session = await createVote(admin, { seats: SEATS });
      const path = `/voting-sessions/${session.id}`;
      const list = `/seat-lists/${session.id}`;
      const attempts = await Promise.all([
        admin('PUT', `${path}/ballots`, { ballots: [] }),
        admin('POST', `${list}/seats`, { voters: [{ voterIdentifier: 'X', label: 'X' }] }),
        admin('DELETE', `${list}/seats/${seatOf(session, 'NL')}`),
      ]);
      expect(attempts.map((res) => res.status)).toEqual([409, 409, 409]);
    });

    it('hides drafts from members', async () => {
      const { body } = await admin<VotingSessionDto>('POST', '/voting-sessions', {
        name: 'Draft',
        type: 'FORM_SECRET',
      });
      expect((await nl('GET', `/voting-sessions/${body.id}`)).status).toBe(404);
      const list = await nl<{ sessions: unknown[] }>('GET', '/voting-sessions');
      expect(list.body.sessions).toEqual([]);
    });
  });

  describe('guests', () => {
    const setup = async () => {
      const session = await createVote(admin, {
        seats: [...SEATS, { voterIdentifier: 'G', label: 'Guest seat', isGuest: true }],
      });
      const codePath = `/voting-sessions/${session.id}/tickets/${seatOf(session, 'G')}/guest-code`;
      const newCode = async () => (await admin<GuestCodeDto>('POST', codePath, {})).body.code;
      return { session, newCode, path: `/vote/guest/${session.id}` };
    };

    it('accepts one vote per code, and a new code replaces the old one', async () => {
      const { session, newCode, path } = await setup();
      const guest = await apiAs(bundle, null);
      const oldCode = await newCode();
      const code = await newCode();

      expect((await guest('GET', path, undefined, { 'X-Guest-Code': oldCode })).status).toBe(401);
      const submit = (idempotencyKey: string) =>
        guest<VoteReceiptDto & ErrorBody>('POST', path, {
          code,
          idempotencyKey,
          choices: choicesFor(session, 0),
        });
      expect((await submit('first')).status).toBe(200);
      expect((await submit('second')).body.error.code).toBe('ALREADY_VOTED');

      const stored = await bundle.deps.prisma.votingTicket.findMany();
      expect(JSON.stringify(stored)).not.toContain(code);
    });

    it('slows down guessing, without locking out a real guest on the same network', async () => {
      const { newCode, path } = await setup();
      const guest = await apiAs(bundle, null);
      const code = await newCode();
      const statuses: number[] = [];
      for (let i = 0; i < 21; i += 1) {
        const res = await guest('GET', path, undefined, { 'X-Guest-Code': `wrong-${i}` });
        statuses.push(res.status);
      }
      expect(statuses.slice(0, 20).every((status) => status === 401)).toBe(true);
      expect(statuses[20]).toBe(429);
      expect((await guest('GET', path, undefined, { 'X-Guest-Code': code })).status).toBe(200);
    });
  });

  describe('the list of an event', () => {
    const holdersIn = async ({ id }: VotingSessionDto) =>
      Object.fromEntries(
        (await expectOk(admin<VotingSessionDto>('GET', `/voting-sessions/${id}`))).tickets.map(
          (seat) => [seat.voterIdentifier, seat.holderUserId],
        ),
      );
    const setup = async () => {
      const { id: eventId } = await createGaEventRow(bundle.prismaHandle.pool, { name: 'GA' });
      const list = `/seat-lists/${eventId}`;
      const { seats } = await expectOk(
        admin<SeatListDto>('POST', `${list}/seats`, { voters: SEATS }),
      );
      const seatId = (code: string) =>
        seats.find((seat) => seat.voterIdentifier === code)?.id ?? '';
      const giveTo = (code: string, newHolderUserId: string) =>
        expectOk(
          admin('PUT', `${list}/seats/${seatId(code)}/holder`, { newHolderUserId, reason: 'Ill' }),
        );
      return { eventId, list, seatId, giveTo };
    };

    it('is the same for every vote, and what is open or over keeps its own copy', async () => {
      const { eventId, list, seatId } = await setup();
      const open = await createVote(admin, { eventId });
      const prepared = await createVote(admin, { eventId, start: false });
      const both = { NL: 'delegate_nl', IT: 'delegate_it' };
      expect(await holdersIn(open)).toEqual(both);
      expect(await holdersIn(prepared)).toEqual(both);

      await expectOk(admin('DELETE', `${list}/seats/${seatId('IT')}`));
      expect(await holdersIn(prepared)).toEqual({ NL: 'delegate_nl' });
      expect(await holdersIn(open)).toEqual(both);
      expect((await vote(it_, open, 'IT', 0)).status).toBe(200);
      expect((await closeAndCount(open)).totalSessionWeight).toBe(2);
    });

    it('gives a new holder the seat in the votes that are open, unless it voted there', async () => {
      const { eventId, giveTo } = await setup();
      const voted = await createVote(admin, { eventId });
      const open = await createVote(admin, { eventId });
      const over = await createVote(admin, { eventId });
      await vote(nl, voted, 'NL', 0);
      await closeAndCount(over);

      await giveTo('NL', 'delegate_it');
      expect((await holdersIn(voted)).NL).toBe('delegate_nl');
      expect((await holdersIn(over)).NL).toBe('delegate_nl');
      expect((await vote(nl, open, 'NL', 0)).status).toBe(403);
      expect((await vote(it_, open, 'NL', 0)).status).toBe(200);
    });

    it('lets a country that is added during the roll call still answer it', async () => {
      const { eventId, list } = await setup();
      const rollCall = await createVote(admin, { type: 'ROLL_CALL', eventId });
      const secret = await createVote(admin, { eventId });
      await expectOk(
        admin('POST', `${list}/seats`, { voters: [{ voterIdentifier: 'ES', label: 'Spain' }] }),
      );
      expect(Object.keys(await holdersIn(rollCall)).sort()).toEqual(['ES', 'IT', 'NL']);
      expect(Object.keys(await holdersIn(secret)).sort()).toEqual(['IT', 'NL']);
    });
  });

  describe('voter roll', () => {
    const importCsv = (session: VotingSessionDto, csv: string) => {
      const form = new FormData();
      form.append('file', new File([csv], 'roll.csv', { type: 'text/csv' }));
      return admin<SeatListDto & ErrorBody>('POST', `/seat-lists/${session.id}/import`, form);
    };

    it('imports a file, and creates placeholders for holders who never signed in', async () => {
      const session = await createVote(admin, { isWeighted: true, start: false });
      const { status, body } = await importCsv(
        session,
        'voterIdentifier;label;weight;holderUserId\nES;ESN Spain;4;New.Person\nPT;ESN Portugal;;\n',
      );
      expect(status).toBe(201);
      expect(body.seats.map((seat) => seat.weight)).toEqual([4, 1]);
      expect(body.seats.map((seat) => seat.holderUserId)).toContain('new.person');
    });

    it('updates the weights from percentages and keeps who votes, only for the whole list', async () => {
      const list = await createVote(admin, { isWeighted: true, seats: SEATS, start: false });
      const change = (csv: string) =>
        importCsv(list, `voterIdentifier;label;weightPercentage\n${csv}`);
      const partial = await change('NL;ESN Netherlands;100%\n');
      expect([partial.status, partial.body.error.code]).toEqual([400, 'INVALID_FILE']);

      const { body } = await change('NL;ESN Netherlands;50%\nIT;ESN Italy;30%\nES;ESN Spain;20%\n');
      const seats = body.seats.map((seat) => [
        seat.voterIdentifier,
        seat.weight,
        seat.holderUserId,
      ]);
      expect(seats.sort()).toEqual([
        ['ES', 2, null],
        ['IT', 3, 'delegate_it'],
        ['NL', 5, 'delegate_nl'],
      ]);
    });

    it('imports nothing at all when one row is invalid or duplicate', async () => {
      const session = await createVote(admin, { start: false });
      const invalid = await importCsv(session, 'voterIdentifier,label,weight\nA,A,1\nB,B,-2\n');
      expect([invalid.status, invalid.body.error.code]).toEqual([400, 'INVALID_FILE']);
      const duplicate = await importCsv(session, 'voterIdentifier,label\nA,Same\nB,same\n');
      expect([duplicate.status, duplicate.body.error.code]).toEqual([409, 'DUPLICATE_VOTER']);

      const list = await expectOk(admin<SeatListDto>('GET', `/seat-lists/${session.id}`));
      expect(list.seats).toEqual([]);
    });
  });

  it('adds up a show of hands from the choice of each seat, and names them in the results', async () => {
    const session = await createVote(admin, {
      type: 'IMMEDIATE',
      seats: SEATS,
      isWeighted: true,
    });
    const ballot = session.ballots[0];
    const save = (seatChoices: Record<string, string | null>, publish = false) =>
      admin<VotingResultsDto & ErrorBody>(
        'POST',
        `/voting-sessions/${session.id}/immediate-results`,
        { publish, ballotCounts: [{ ballotId: ballot?.id, seatChoices }] },
      );
    const approve = ballot?.options[0]?.id ?? '';
    const [seatNl, seatIt] = [seatOf(session, 'NL'), seatOf(session, 'IT')];

    expect((await save({ unknown: approve })).body.error.code).toBe('UNKNOWN_SEAT');
    expect((await save({ [seatNl]: 'unknown' })).body.error.code).toBe('INVALID_COUNTS');

    // The draft comes back as it was written down, and a later save replaces it.
    expect((await save({ [seatIt]: approve })).body.ballots[0]?.castWeight).toBe(2);
    const draft = await save({ [seatNl]: approve, [seatIt]: null }, true);
    expect(draft.body.ballots[0]?.seatChoices).toEqual({ [seatNl]: approve, [seatIt]: null });

    const { body } = await nl<VotingResultsDto>('GET', `/voting-sessions/${session.id}/results`);
    expect(body.absentWeight).toBe(0);
    expect(body.ballots[0]).toMatchObject({
      winnerOptionId: approve,
      options: [{ voters: ['ESN Netherlands'] }, { voters: [], weight: 0 }],
      abstainVoters: ['ESN Italy'],
    });
  });

  it('shows a draft to the members at the moment it opens', async () => {
    const vote = await createVote(admin, { seats: SEATS, start: false });
    const path = `/voting-sessions/${vote.id}`;
    await expectOk(admin('PUT', path, { publishedSince: null }));
    expect((await nl('GET', path)).status).toBe(404);
    await expectOk(admin('POST', `${path}/start`, { minutes: 30 }));
    expect((await nl('GET', path)).status).toBe(200);
  });

  it('takes no answers for a roll call or a show of hands that is not open', async () => {
    const rollCall = await createVote(admin, { type: 'ROLL_CALL', seats: SEATS, start: false });
    const hands = await createVote(admin, { type: 'IMMEDIATE', seats: SEATS, start: false });
    const code = await readCheckInCode(bundle.prismaHandle.prisma, rollCall.id);
    const refused = await Promise.all([
      nl<ErrorBody>('POST', `/voting-sessions/${rollCall.id}/roll-call/check-in`, code),
      admin<ErrorBody>('POST', `/voting-sessions/${rollCall.id}/roll-call/results`, {
        publish: true,
      }),
      admin<ErrorBody>('POST', `/voting-sessions/${hands.id}/immediate-results`, {
        ballotCounts: [],
        publish: true,
      }),
    ]);
    expect(refused.map(({ body }) => body.error.code)).toEqual(Array(3).fill('VOTING_NOT_STARTED'));
  });

  it('checks delegates in with the rotating code and publishes the attendance', async () => {
    const session = await createVote(admin, { type: 'ROLL_CALL', seats: SEATS });
    const path = `/voting-sessions/${session.id}`;
    const { body: onScreen } = await admin<RollCallQrTokenDto>('GET', `${path}/roll-call/qr-token`);
    const code = await readCheckInCode(bundle.prismaHandle.prisma, session.id);
    const checkIn = (as: ApiClient, input: object) =>
      as<{ error?: { code: string } }>('POST', `${path}/roll-call/check-in`, input);

    const forged = await checkIn(nl, { ...code, token: '1.forged' });
    expect(forged.body.error?.code).toBe('INVALID_QR_TOKEN');
    // Everything that a forwarded picture of the screen shows
    const picture = await checkIn(nl, { token: onScreen.token, number: onScreen.number });
    expect(picture.body.error?.code).toBe('CHECK_IN_NUMBER_TOO_EARLY');
    expect((await checkIn(nl, code)).status).toBe(200);
    await admin('POST', `${path}/roll-call/results`, { publish: true });

    const { body } = await nl<VotingResultsDto>('GET', `${path}/results`);
    expect(body.attendance).toEqual({ present: ['ESN Netherlands'], absent: ['ESN Italy'] });
    // Being present or absent never changes who may vote elsewhere, and check-in is closed now.
    expect((await checkIn(it_, code)).status).toBe(409);
  });

  it('stops somebody who guesses the number of a roll call', async () => {
    const session = await createVote(admin, { type: 'ROLL_CALL', seats: SEATS });
    const { token, number } = await readCheckInCode(bundle.prismaHandle.prisma, session.id);
    const wrong = String((Number(number) + 1) % 10_000).padStart(4, '0');
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const path = `/voting-sessions/${session.id}/roll-call/check-in`;
      statuses.push((await nl('POST', path, { token, number: wrong })).status);
    }
    expect(statuses).toEqual([400, 400, 400, 400, 400, 429]);
  });

  it('checks the quorum with the last roll call of the event, and keeps what it was', async () => {
    const { id: eventId } = await createGaEventRow(bundle.prismaHandle.pool, { name: 'GA' });
    const budget = await createVote(admin, {
      eventId,
      seats: SEATS,
      isWeighted: true,
      start: false,
    });
    const path = `/voting-sessions/${budget.id}`;
    const quorum = async () => (await admin<QuorumBody>('GET', `${path}/quorum`)).body.quorum;
    // One of no event could be of another meeting
    await createVote(admin, { type: 'ROLL_CALL', seats: SEATS });
    const rollCall = await createVote(admin, { eventId, type: 'ROLL_CALL', start: false });
    expect(await quorum()).toBeNull();
    await expectOk(admin('POST', `/voting-sessions/${rollCall.id}/start`, {}));

    const { tickets } = await expectOk(
      admin<VotingSessionDto>('GET', `/voting-sessions/${rollCall.id}`),
    );
    const setPresent = (code: string, present: boolean) => {
      const seat = tickets.find((ticket) => ticket.voterIdentifier === code);
      const url = `/voting-sessions/${rollCall.id}/tickets/${seat?.id}/presence`;
      return expectOk(admin('PUT', url, { present }));
    };
    await setPresent('IT', true);
    // The roll call counts seats only, but the vote counts 2 of 5 votes.
    expect(await quorum()).toMatchObject({ isMet: false, presentWeight: 2, totalWeight: 5 });
    await setPresent('IT', false);
    await setPresent('NL', true);
    expect(await quorum()).toMatchObject({ isMet: true, presentWeight: 3, seatsNotOnRollCall: 0 });
    await expectOk(admin('PUT', path, { quorumRule: 'HALF_OF_SEATS' }));
    expect(await quorum()).toMatchObject({ isMet: false, presentSeats: 1, totalSeats: 2 });

    // It warns, but the chair decides: the vote can still start.
    await expectOk(admin('POST', `${path}/start`, { endsAt: inMinutes(30) }));
    await setPresent('IT', true);
    const results = await closeAndCount(budget);
    expect(results.quorum).toMatchObject({ isMet: false, presentSeats: 1 });
    expect((await nl('GET', `${path}/quorum`)).status).toBe(403);
  });

  describe('who can vote after a roll call', () => {
    const setup = async (present: string[]) => {
      const { id: eventId } = await createGaEventRow(bundle.prismaHandle.pool, { name: 'GA' });
      const seats = [...SEATS, { voterIdentifier: 'ES', label: 'ESN Spain' }];
      const rollCall = await createVote(admin, { eventId, seats, type: 'ROLL_CALL' });
      const setPresent = (session: VotingSessionDto, code: string, isPresent = true) =>
        admin<ErrorBody>(
          'PUT',
          `/voting-sessions/${session.id}/tickets/${seatOf(session, code)}/presence`,
          { present: isPresent },
        );
      for (const code of present) await expectOk(setPresent(rollCall, code));
      return { eventId, rollCall, setPresent };
    };
    const blocksOf = async ({ id }: VotingSessionDto) => {
      const { tickets } = await expectOk(admin<VotingSessionDto>('GET', `/voting-sessions/${id}`));
      return Object.fromEntries(tickets.map((seat) => [seat.voterIdentifier, seat.blockedBy]));
    };
    const pendingOf = async (client: ApiClient) =>
      (await expectOk(client<PendingVotesDto>('GET', '/voting-sessions/my-pending'))).sessions
        .length;

    it('lets only the seats vote that were present, and says why the others cannot', async () => {
      const { eventId } = await setup(['NL']);
      const blocks = { NL: null, IT: 'NOT_PRESENT', ES: 'NO_VOTER' };
      expect(await blocksOf(await createVote(admin, { eventId, start: false }))).toEqual(blocks);
      const session = await createVote(admin, { eventId });
      expect(await blocksOf(session)).toEqual(blocks);
      expect([await pendingOf(nl), await pendingOf(it_)]).toEqual([1, 0]);

      const refused = await vote(it_, session, 'IT', 0);
      expect(refused.status).toBe(403);
      expect(refused.body.error.code).toBe('NOT_PRESENT');
      const early = () =>
        expectOk(admin<EarlyEndDto>('POST', `/voting-sessions/${session.id}/check-early-end`));
      expect((await early()).ended).toBe(false);
      await expectOk(vote(nl, session, 'NL', 0));
      // Nobody waits for a seat that cannot vote
      expect((await early()).ended).toBe(true);
    });

    it('lets somebody vote who comes in late, from the roll call or in the vote itself', async () => {
      const { eventId, rollCall, setPresent } = await setup(['NL']);
      const session = await createVote(admin, { eventId });
      await expectOk(setPresent(rollCall, 'IT'));
      expect(await blocksOf(session)).toMatchObject({ NL: null, IT: null });
      await expectOk(setPresent(rollCall, 'IT', false));
      expect((await vote(it_, session, 'IT', 0)).status).toBe(403);

      await expectOk(
        admin('POST', `/voting-sessions/${rollCall.id}/roll-call/results`, { publish: true }),
      );
      expect((await setPresent(rollCall, 'IT')).status).toBe(409);
      await expectOk(setPresent(session, 'IT'));
      await expectOk(vote(it_, session, 'IT', 0));
      // A vote that was cast stays
      expect((await setPresent(session, 'IT', false)).status).toBe(409);
    });

    it('tells somebody once who comes in late with a proxy', async () => {
      const { id: eventId } = await createGaEventRow(bundle.prismaHandle.pool, { name: 'GA' });
      const seats = [
        ...SEATS,
        { voterIdentifier: 'ES', label: 'ESN Spain', holderUserId: 'delegate_it' },
      ];
      const rollCall = await createVote(admin, { eventId, seats, type: 'ROLL_CALL' });
      const seatIds = ['NL', 'IT', 'ES'].map((code) => seatOf(rollCall, code));
      const setPresent = (presentSeatIds: string[]) =>
        expectOk(
          admin('POST', `/voting-sessions/${rollCall.id}/roll-call/results`, {
            presentSeatIds,
            publish: false,
          }),
        );
      await setPresent(seatIds.slice(0, 1));
      await createVote(admin, { eventId });
      const news: string[] = [];
      const unsubscribe = bundle.deps.realtime.subscribe(realtimeChannels.user('delegate_it'), {
        send: async (event) => {
          news.push(event);
        },
        close: () => undefined,
      });
      await setPresent(seatIds);
      unsubscribe();
      expect(news.filter((event) => event === 'notification.created')).toHaveLength(1);
      expect(await pendingOf(it_)).toBe(1);
    });

    it('follows the last roll call, and keeps the one an open vote started with', async () => {
      const { eventId } = await setup(['NL', 'IT']);
      const first = await createVote(admin, { eventId });
      const later = await createVote(admin, { eventId, type: 'ROLL_CALL' });
      const url = `/voting-sessions/${later.id}/tickets/${seatOf(later, 'IT')}/presence`;
      await expectOk(admin('PUT', url, { present: true }));
      const second = await createVote(admin, { eventId });
      expect(await blocksOf(first)).toMatchObject({ NL: null, IT: null });
      expect(await blocksOf(second)).toMatchObject({ NL: 'NOT_PRESENT', IT: null });
    });

    it('stays with the last roll call when somebody corrects an earlier one', async () => {
      const { eventId, rollCall, setPresent } = await setup(['NL']);
      const later = await createVote(admin, { eventId, type: 'ROLL_CALL' });
      await expectOk(setPresent(later, 'IT'));
      await expectOk(setPresent(rollCall, 'NL', false));
      await expectOk(setPresent(rollCall, 'NL'));
      const session = await createVote(admin, { eventId });
      expect(await blocksOf(session)).toMatchObject({ NL: 'NOT_PRESENT', IT: null });
    });

    it('lets every seat vote while nobody was checked in at a roll call', async () => {
      const { eventId, setPresent } = await setup([]);
      const session = await createVote(admin, { eventId });
      expect(await blocksOf(session)).toMatchObject({ NL: null, IT: null });
      expect((await setPresent(session, 'IT')).status).toBe(409);
      await expectOk(vote(it_, session, 'IT', 0));
    });
  });

  it('tells the plenary of the event when a vote starts and stops, but not which vote', async () => {
    const { id: eventId } = await createGaEventRow(bundle.prismaHandle.pool, { name: 'GA' });
    const session = await createVote(admin, { seats: SEATS, start: false });
    await admin('PUT', `/voting-sessions/${session.id}`, { eventId });

    const events: unknown[] = [];
    const unsubscribe = bundle.deps.realtime.subscribe(realtimeChannels.agenda(eventId), {
      send: async (event, data) => {
        events.push([event, data]);
      },
      close: () => undefined,
    });
    await admin('POST', `/voting-sessions/${session.id}/start`, { endsAt: inMinutes(30) });
    expect(events).toEqual([['voting.updated', { eventId }]]);
    await admin('POST', `/voting-sessions/${session.id}/stop`);
    unsubscribe();
    expect(events).toHaveLength(2);
    expect(events[1]).toEqual(['voting.updated', { eventId }]);
  });

  it('streams turnout to managers only, and 404s for unknown sessions', async () => {
    const session = await createVote(admin, { seats: SEATS });
    expect((await nl('GET', `/sse/voting-sessions/${session.id}`)).status).toBe(403);
    expect((await admin('GET', '/sse/voting-sessions/missing')).status).toBe(404);

    const res = await bundle.app.request(`/api/v1/sse/voting-sessions/${session.id}`, {
      headers: { Cookie: admin.cookie ?? '' },
    });
    const reader = res.body?.getReader();
    if (!reader) throw new Error('No stream');
    const decoder = new TextDecoder();
    expect(decoder.decode((await reader.read()).value)).toContain('event: connected');
    await vote(nl, session, 'NL', 0);
    const event = decoder.decode((await reader.read()).value);
    expect(event).toContain('event: ');
    // Turnout events must not leak what was chosen.
    expect(event).not.toContain(session.ballots[0]?.options[0]?.id);
    bundle.deps.realtime.closeAll();
    await reader.cancel();
  });

  describe('statutory eligibility and manual count safeguards', () => {
    it('never gives a seat to somebody who checks the votes', async () => {
      await bundle.deps.prisma.permissionRoleMember.create({
        data: { roleId: 'role-scrutineer', userId: 'scrutineer' },
      });
      const session = await createVote(admin, { seats: SEATS, start: false });
      const list = `/seat-lists/${session.id}/seats`;
      const refused = await Promise.all([
        admin<ErrorBody>('POST', list, {
          voters: [{ voterIdentifier: 'SC', label: 'Own seat', holderUserId: 'scrutineer' }],
        }),
        admin<ErrorBody>('PUT', `${list}/${seatOf(session, 'NL')}/holder`, {
          newHolderUserId: 'scrutineer',
          reason: 'Conflict test',
        }),
      ]);
      expect(refused.map(({ status, body }) => [status, body.error.code])).toEqual(
        Array(2).fill([409, 'SCRUTINEER_IS_VOTER']),
      );
    });

    it('gives no seat in the assembly to people who may not represent an organisation', async () => {
      const { id: eventId } = await createGaEventRow(bundle.prismaHandle.pool, { name: 'GA 2027' });
      const list = `/seat-lists/${eventId}/seats`;

      // admin holds international.president (INTERNATIONAL_BOARD) and may not represent one.
      const excludedAdd = await admin<ErrorBody>('POST', list, {
        voters: [{ voterIdentifier: 'IB', label: 'Board Seat', holderUserId: 'admin' }],
      });
      expect([excludedAdd.status, excludedAdd.body.error.code]).toEqual([400, 'MAY_NOT_REPRESENT']);

      const itRoll = await admin<SeatListDto>('POST', list, {
        voters: [{ voterIdentifier: 'IT', label: 'Italy', holderUserId: 'delegate_it' }],
      });
      expect(itRoll.status).toBe(201);
      const itTicketId = itRoll.body.seats.find((t) => t.voterIdentifier === 'IT')?.id ?? '';

      const excludedReassign = await admin<ErrorBody>('PUT', `${list}/${itTicketId}/holder`, {
        newHolderUserId: 'admin',
        reason: 'Invalid IB holder',
      });
      expect([excludedReassign.status, excludedReassign.body.error.code]).toEqual([
        400,
        'MAY_NOT_REPRESENT',
      ]);
    });

    it('counts a seat with a choice as taking part, also when its box was not ticked', async () => {
      const session = await createVote(admin, {
        type: 'IMMEDIATE',
        seats: SEATS,
        isWeighted: true,
        start: false,
      });
      const options = ['Yes', 'No'];
      const { ballots } = await expectOk(
        admin<VotingSessionDto>('PUT', `/voting-sessions/${session.id}/ballots`, {
          ballots: [
            { text: 'Per seat', majorityType: 'SIMPLE', options },
            { text: 'In total', majorityType: 'SIMPLE', options },
          ],
        }),
      );
      await expectOk(admin('POST', `/voting-sessions/${session.id}/start`, {}));
      const [perSeat, inTotal] = ballots;
      const saved = await admin('POST', `/voting-sessions/${session.id}/immediate-results`, {
        publish: false,
        participantSeatIds: [seatOf(session, 'NL')],
        ballotCounts: [
          {
            ballotId: perSeat?.id,
            optionWeights: {},
            abstainWeight: 0,
            seatChoices: { [seatOf(session, 'IT')]: perSeat?.options[0]?.id },
          },
          {
            ballotId: inTotal?.id,
            optionWeights: { [inTotal?.options[0]?.id ?? '']: 3 },
            abstainWeight: 0,
          },
        ],
      });
      expect(saved.status).toBe(200);
    });

    it('does not give a scrutineer or a board member the seat with their e-mail address at sign-in', async () => {
      const { id: eventId } = await createGaEventRow(bundle.prismaHandle.pool, { name: 'GA 2027' });
      const holderAfterSignIn = async (body: object, roles: string[]) => {
        const { id, eventId: event } = await expectOk(
          admin<VotingSessionDto>('POST', '/voting-sessions', {
            name: 'By e-mail',
            type: 'FORM_SECRET',
            ...body,
          }),
        );
        await expectOk(
          admin('POST', `/seat-lists/${event ?? id}/seats`, {
            voters: [{ voterIdentifier: 'NL', label: 'NL', holderEmail: 'anna@esn.test' }],
          }),
        );
        await completeLogin(
          bundle.deps.prisma,
          bundle.deps.env,
          {
            userId: 'anna',
            email: 'anna@esn.test',
            firstName: 'Anna',
            lastName: 'New',
            roles,
            sectionCode: 'NL-AMST-ESN',
            section: 'ESN Amsterdam',
            country: 'Netherlands',
            avatarUrl: null,
          },
          { ipAddress: null, userAgent: null },
        );
        const owner = event ? { eventId: event } : { sessionId: id };
        const [seat] = await bundle.deps.prisma.votingTicket.findMany({ where: owner });
        await bundle.deps.prisma.votingTicket.deleteMany();
        await bundle.deps.prisma.user.update({ where: { id: 'anna' }, data: { email: '' } });
        return seat?.holderUserId;
      };
      const board = ['international.president'];
      expect(await holderAfterSignIn({ eventId }, board)).toBeNull();
      expect(await holderAfterSignIn({}, board)).toBe('anna');
      expect(await holderAfterSignIn({ eventId }, [])).toBe('anna');
      await bundle.deps.prisma.permissionRoleMember.create({
        data: { roleId: 'role-scrutineer', userId: 'anna' },
      });
      expect(await holderAfterSignIn({}, [])).toBeNull();
    });

    it('lets the chair repair one seat while another one still breaks a rule', async () => {
      const { id: eventId } = await createGaEventRow(bundle.prismaHandle.pool, { name: 'GA 2027' });
      const session = await createVote(admin, { eventId, seats: SEATS, start: false });
      // Two wrong holders, from before the rule or because somebody got a new role afterwards
      await bundle.deps.prisma.votingTicket.updateMany({
        where: { eventId },
        data: { holderUserId: 'admin' },
      });
      const repaired = await admin(
        'PUT',
        `/seat-lists/${eventId}/seats/${seatOf(session, 'NL')}/holder`,
        { newHolderUserId: 'delegate_nl', reason: 'Right person' },
      );
      expect(repaired.status).toBe(200);
      // The form sends the event along, also when only the name changed
      const renamed = await admin('PUT', `/voting-sessions/${session.id}`, {
        name: 'New',
        eventId,
      });
      expect(renamed.status).toBe(200);

      const start = await admin<ErrorBody>('POST', `/voting-sessions/${session.id}/start`, {
        endsAt: inMinutes(30),
      });
      expect([start.status, start.body.error.code]).toEqual([400, 'MAY_NOT_REPRESENT']);
    });

    it('publishes and starts by its own clock', async () => {
      const vote = await createVote(admin, { seats: SEATS, start: false });
      const path = `/voting-sessions/${vote.id}`;
      const before = Date.now();
      const isBetween = (time: string | null, minutes: number) => {
        const start = Date.parse(time ?? '') - minutes * 60_000;
        expect(start).toBeGreaterThanOrEqual(before);
        expect(start).toBeLessThanOrEqual(Date.now());
      };

      const published = await expectOk(
        admin<VotingSessionDto>('PUT', path, { publishedSince: 'now' }),
      );
      expect(published.status).toBe('READY');
      isBetween(published.publishedSince, 0);

      for (const end of [{}, { minutes: 30, endsAt: inMinutes(30) }, { minutes: 5 }]) {
        expect((await admin('POST', `${path}/start`, end)).status).toBe(400);
      }
      isBetween(
        (await expectOk(admin<VotingSessionDto>('POST', `${path}/start`, { minutes: 30 }))).endsAt,
        30,
      );
    });

    it('caps a manual count at the seats that took part, and never at the roll call', async () => {
      const session = await createVote(admin, {
        type: 'IMMEDIATE',
        seats: SEATS,
        isWeighted: true,
      });
      const ballot = session.ballots[0];
      const approve = ballot?.options[0]?.id ?? '';
      const reject = ballot?.options[1]?.id ?? '';
      const seatIt = seatOf(session, 'IT');

      // With participantSeatIds = [IT] (weight 2), counts totaling 3 must be rejected.
      const overParticipants = await admin<ErrorBody>(
        'POST',
        `/voting-sessions/${session.id}/immediate-results`,
        {
          publish: false,
          participantSeatIds: [seatIt],
          ballotCounts: [
            {
              ballotId: ballot?.id,
              optionWeights: { [approve]: 2, [reject]: 1 },
              abstainWeight: 0,
            },
          ],
        },
      );
      expect([overParticipants.status, overParticipants.body.error.code]).toEqual([
        400,
        'INVALID_COUNTS',
      ]);

      const withinParticipants = await admin(
        'POST',
        `/voting-sessions/${session.id}/immediate-results`,
        {
          publish: false,
          participantSeatIds: [seatIt],
          ballotCounts: [
            {
              ballotId: ballot?.id,
              optionWeights: { [approve]: 2, [reject]: 0 },
              abstainWeight: 0,
            },
          ],
        },
      );
      expect(withinParticipants.status).toBe(200);

      // Nobody ticked, and only IT (2 of 3 votes) at the roll call: somebody can have come in later.
      const rollCall = await createVote(admin, {
        type: 'ROLL_CALL',
        seats: SEATS,
        isWeighted: true,
      });
      await admin(
        'PUT',
        `/voting-sessions/${rollCall.id}/tickets/${seatOf(rollCall, 'IT')}/presence`,
        { present: true },
      );
      const moreThanRollCall = await admin(
        'POST',
        `/voting-sessions/${session.id}/immediate-results`,
        {
          publish: true,
          participantSeatIds: [],
          ballotCounts: [
            {
              ballotId: ballot?.id,
              optionWeights: { [approve]: 2, [reject]: 1 },
              abstainWeight: 0,
            },
          ],
        },
      );
      expect(moreThanRollCall.status).toBe(200);
    });
  });
});
