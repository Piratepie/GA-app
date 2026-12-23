import type {
  ApplicationDto,
  CleanupResultDto,
  OpportunityDto,
  TicketHistoryDto,
  VotingSessionDto,
} from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createVote, inMinutes, seatOf } from '../setup/voting.js';

interface ErrorBody {
  error: { code: string };
}

describe('Personal data (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let nl: ApiClient;
  let logStart = 0;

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
    const last = await bundle.prismaHandle.prisma.activityLogEntry.aggregate({
      _max: { seq: true },
    });
    logStart = last._max.seq ?? 0;
    [admin, nl] = await Promise.all([apiAs(bundle, 'admin'), apiAs(bundle, 'delegate_nl')]);
  });

  const applyToOpportunity = async () => {
    const opportunity = await expectOk(
      admin<OpportunityDto>('POST', '/opportunities', {
        name: 'Treasurer',
        publishedSince: inMinutes(-1),
      }),
    );
    await expectOk(
      nl<ApplicationDto>('POST', `/opportunities/${opportunity.id}/applications`, {
        motivation: 'Numbers are fun',
      }),
    );
    return opportunity.id;
  };

  /**
   * Every text and JSON column of every table, so that a new table cannot be forgotten.
   * Of the activity log, which no test can empty, only what this test added.
   */
  const findInDatabase = async (needle: string): Promise<string[]> => {
    const { pool } = bundle.prismaHandle;
    const { rows } = await pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );
    const hits: string[] = [];
    for (const { table_name } of rows) {
      const found = await pool.query(
        `SELECT 1 FROM "${table_name}" AS t WHERE t::text ILIKE $1
         ${table_name === 'activity_log' ? `AND seq > ${logStart}` : ''} LIMIT 1`,
        [`%${needle}%`],
      );
      if (found.rowCount) hits.push(table_name);
    }
    return hits;
  };

  it('INVARIANT: removing a member leaves their username nowhere in the database', async () => {
    const { prisma } = bundle.prismaHandle;
    await applyToOpportunity();
    const category = await prisma.category.create({ data: { name: 'Board', color: 'ESNcyan' } });
    const event = await prisma.gaEvent.create({ data: { name: 'GA' } });
    const topic = await prisma.topic.create({
      data: {
        type: 'STANDARD',
        name: 'Candidate',
        content: '',
        categoryId: category.id,
        eventId: event.id,
        publishedSince: new Date(),
        subjects: {
          create: { type: 'USER', externalId: 'delegate_nl', userId: 'delegate_nl', name: 'Anna' },
        },
      },
    });
    const question = await expectOk(
      nl<{ id: string }>('POST', `/topics/${topic.id}/questions`, { summary: 'Why?', text: '' }),
    );
    const session = await createVote(admin, {
      seats: [{ voterIdentifier: 'NL', label: 'ESN Netherlands', holderUserId: 'delegate_nl' }],
    });
    const reassign = (newHolderUserId: string) =>
      admin('POST', `/voting-sessions/${session.id}/tickets/${seatOf(session, 'NL')}/reassign`, {
        newHolderUserId,
        reason: 'Fell ill',
      });
    await expectOk(reassign('delegate_it'));
    await expectOk(reassign('delegate_nl'));
    expect(await findInDatabase('delegate_nl')).not.toEqual([]);

    expect((await nl('DELETE', '/users/delegate_it')).status).toBe(403);
    expect((await admin('DELETE', '/users/delegate_nl')).status).toBe(204);

    expect(await findInDatabase('delegate_nl')).toEqual([]);
    expect(await findInDatabase('Fell ill')).toEqual([]);
    expect((await nl('GET', '/auth/me')).status).toBe(401);
    const kept = await prisma.question.findUniqueOrThrow({
      where: { id: question.id },
      include: { author: true },
    });
    expect(kept.author).toMatchObject({ firstName: 'Former', lastName: 'member' });
    const history = await expectOk(
      admin<{ changes: TicketHistoryDto[] }>(
        'GET',
        `/voting-sessions/${session.id}/tickets/${seatOf(session, 'NL')}/history`,
      ),
    );
    expect(history.changes).toHaveLength(2);
    const search = await admin<{ users: unknown[] }>('GET', '/users?search=former');
    expect(search.body.users).toEqual([]);
  });

  it('refuses to remove administrators and unknown members', async () => {
    const own = await admin<ErrorBody>('DELETE', '/users/admin');
    expect([own.status, own.body.error.code]).toEqual([409, 'USER_IS_ADMIN']);
    expect((await admin('DELETE', '/users/nobody')).status).toBe(404);
  });

  it('deletes old applications and addresses only when a period is set', async () => {
    const { prisma } = bundle.prismaHandle;
    const longAgo = new Date(Date.now() - 400 * 24 * 60 * 60_000);
    const oldId = await applyToOpportunity();
    await applyToOpportunity();
    await prisma.opportunity.update({ where: { id: oldId }, data: { archivedAt: longAgo } });
    const session: VotingSessionDto = await createVote(admin, {
      seats: [{ voterIdentifier: 'NL', label: 'ESN Netherlands', holderUserId: 'delegate_nl' }],
    });
    await prisma.votingSession.update({ where: { id: session.id }, data: { endsAt: longAgo } });
    await prisma.votingTicket.updateMany({ data: { ipAddress: '192.0.2.1', userAgent: 'Phone' } });
    const event = await prisma.gaEvent.create({
      data: { name: 'Old GA', agendaItems: { create: { title: 'Budget', sortOrder: 1 } } },
      include: { agendaItems: true },
    });
    const itemId = event.agendaItems[0]?.id ?? '';
    await prisma.speakerRequest.createMany({
      data: [longAgo, new Date()].map((requestedAt) => ({
        itemId,
        type: 'SPEAK' as const,
        guestName: 'Guest',
        requestedAt,
      })),
    });
    await prisma.motion.createMany({
      data: [longAgo, new Date()].map((createdAt) => ({
        eventId: event.id,
        kind: 'EXCLUDE' as const,
        text: 'Somebody',
        guestName: 'Guest',
        createdAt,
      })),
    });
    const cleanUp = async () =>
      (await expectOk(admin<CleanupResultDto>('POST', '/statistics/cleanup'))).applications;

    expect(await cleanUp()).toBe(0);
    expect(await prisma.votingTicket.count({ where: { ipAddress: null } })).toBe(0);

    await prisma.appConfiguration.update({
      where: { id: 1 },
      data: { personalDataRetentionMonths: 12 },
    });
    expect(await cleanUp()).toBe(1);
    expect(await prisma.application.count()).toBe(1);
    expect(await prisma.speakerRequest.count()).toBe(1);
    expect(await prisma.motion.count()).toBe(1);
    expect(await prisma.votingTicket.count({ where: { ipAddress: null, userAgent: null } })).toBe(
      1,
    );
  });
});
