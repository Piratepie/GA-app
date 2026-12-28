import type {
  AdminConfiguration,
  ApplicationDto,
  NotificationListDto,
  OpportunityDto,
  TicketHistoryDto,
  TopicDto,
} from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PersonalDataKeeper } from '../../src/core/personal-data.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createTopicContext } from '../setup/topics.js';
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
    await bundle.prismaHandle.prisma.user.update({
      where: { id: 'ga_secretary' },
      data: { lastLoginAt: new Date() },
    });
    const team = await admin<ErrorBody>('DELETE', '/users/ga_secretary');
    expect([team.status, team.body.error.code]).toEqual([409, 'USER_IS_ADMIN']);
    expect((await admin('DELETE', '/users/nobody')).status).toBe(404);
    expect((await admin('DELETE', '/users/__former_member__')).status).toBe(404);
  });

  it('erases personal private attachments from database and storage immediately on removal while keeping delegation letters', async () => {
    const { prisma } = bundle.prismaHandle;
    const { storage } = bundle.deps;
    const uploadPrivate = async (name: string) => {
      const form = new FormData();
      form.append(
        'file',
        new File([Buffer.from(`%PDF-1.4\n${name}`)], name, { type: 'application/pdf' }),
      );
      form.append('kind', 'PRIVATE_ATTACHMENT');
      return (await expectOk(nl<{ id: string }>('POST', '/media/attachments', form))).id;
    };

    const cvId = await uploadPrivate('cv.pdf');
    const unattachedId = await uploadPrivate('draft.pdf');
    const delegationDocId = await uploadPrivate('delegation.pdf');

    const opportunity = await expectOk(
      admin<OpportunityDto>('POST', '/opportunities', {
        name: 'Board',
        publishedSince: inMinutes(-1),
        expectedAttachments: [{ name: 'CV', isPublic: true }],
      }),
    );
    const application = await expectOk(
      nl<ApplicationDto>('POST', `/opportunities/${opportunity.id}/applications`, {
        motivation: 'Ready',
        attachments: [{ expectedAttachmentName: 'CV', mediaFileId: cvId, isPublic: true }],
      }),
    );
    const topic = await expectOk(
      admin<TopicDto>('POST', '/topics/from-application', {
        applicationId: application.id,
        ...(await createTopicContext(admin)),
        publicFileIds: [cvId],
        approval: { reviewMessage: '' },
      }),
    );
    const copy = await prisma.mediaFile.findUniqueOrThrow({
      where: { id: topic.attachments[0]?.mediaFileId },
    });
    const event = await prisma.gaEvent.create({ data: { name: 'GA Erase Test' } });
    const org = await prisma.nationalOrganisation.create({
      data: { code: 'NL', name: 'ESN Netherlands' },
    });
    await prisma.delegation.create({
      data: { eventId: event.id, organisationId: org.id, documentId: delegationDocId },
    });

    const [cvRow, unattachedRow, delegationRow] = await Promise.all([
      prisma.mediaFile.findUniqueOrThrow({ where: { id: cvId } }),
      prisma.mediaFile.findUniqueOrThrow({ where: { id: unattachedId } }),
      prisma.mediaFile.findUniqueOrThrow({ where: { id: delegationDocId } }),
    ]);
    expect(await storage.exists(cvRow.storageKey)).toBe(true);
    expect(await storage.exists(unattachedRow.storageKey)).toBe(true);
    expect(await storage.exists(delegationRow.storageKey)).toBe(true);

    expect((await admin('DELETE', '/users/delegate_nl')).status).toBe(204);

    // Personal private files are gone from DB and disk immediately
    expect(await prisma.mediaFile.findUnique({ where: { id: cvId } })).toBeNull();
    expect(await prisma.mediaFile.findUnique({ where: { id: unattachedId } })).toBeNull();
    expect(await storage.exists(cvRow.storageKey)).toBe(false);
    expect(await storage.exists(unattachedRow.storageKey)).toBe(false);
    // Also the public copy, although the topic stays
    expect(await storage.exists(copy.storageKey)).toBe(false);
    const left = await expectOk(admin<TopicDto>('GET', `/topics/${topic.id}`));
    expect(left.attachments).toEqual([]);

    // Signed delegation letter stays intact with owner cleared
    const keptDelegation = await prisma.mediaFile.findUnique({ where: { id: delegationDocId } });
    expect(keptDelegation).not.toBeNull();
    expect(keptDelegation?.ownerUserId).toBeNull();
    expect(await storage.exists(delegationRow.storageKey)).toBe(true);
  });

  it('removes a member also when a file cannot be deleted, and leaves the file to the clean-up', async () => {
    const { prisma } = bundle.prismaHandle;
    const form = new FormData();
    form.append('file', new File(['%PDF-1.4\ncv'], 'cv.pdf', { type: 'application/pdf' }));
    form.append('kind', 'PRIVATE_ATTACHMENT');
    const { id } = await expectOk(nl<{ id: string }>('POST', '/media/attachments', form));
    const broken = vi
      .spyOn(bundle.deps.storage, 'delete')
      .mockRejectedValueOnce(new Error('Disk is read-only'));

    expect((await admin('DELETE', '/users/delegate_nl')).status).toBe(204);
    broken.mockRestore();
    expect(await prisma.mediaFile.findUnique({ where: { id } })).toMatchObject({
      ownerUserId: null,
    });
  });

  describe('that is old', () => {
    const DAY = 24 * 60 * 60_000;
    const now = new Date();
    const inDays = (days: number) => new Date(now.getTime() + days * DAY);
    const longAgo = inDays(-400);
    const run = (days: number) => new PersonalDataKeeper(bundle.deps).run(inDays(days));
    const settings = () => expectOk(admin<AdminConfiguration>('GET', '/configurations'));
    const emails = () => bundle.jobQueue.emailJobs;

    beforeEach(() => {
      bundle.jobQueue.emailJobs.length = 0;
    });

    /** One old and one new of everything, and an event without a first day. */
    const fill = async () => {
      const { prisma } = bundle.prismaHandle;
      const [closed, open] = [await applyToOpportunity(), await applyToOpportunity()];
      await prisma.opportunity.update({ where: { id: closed }, data: { closedAt: longAgo } });
      const sessions = [];
      for (const endsAt of [longAgo, inDays(-100), inDays(-10)]) {
        const session = await createVote(admin, {
          seats: [{ voterIdentifier: 'NL', label: 'ESN Netherlands', holderUserId: 'delegate_nl' }],
        });
        await prisma.votingSession.update({ where: { id: session.id }, data: { endsAt } });
        sessions.push(session.id);
      }
      await prisma.votingTicket.updateMany({
        data: { ipAddress: '192.0.2.1', userAgent: 'Phone', holderEmail: 'nl@example.org' },
      });
      const event = await prisma.gaEvent.create({
        data: { name: 'Old GA', agendaItems: { create: { title: 'Budget', sortOrder: 1 } } },
        include: { agendaItems: true },
      });
      const guest = { guestName: 'Guest' };
      const itemId = event.agendaItems[0]?.id ?? '';
      const eventId = event.id;
      const organisations = await Promise.all(
        ['Oldland', 'Newland'].map((name) =>
          prisma.nationalOrganisation.create({ data: { code: name, name } }),
        ),
      );
      for (const [index, moment] of [longAgo, now].entries()) {
        await prisma.speakerRequest.create({
          data: { itemId, type: 'SPEAK', requestedAt: moment, ...guest },
        });
        await prisma.motion.create({
          data: { eventId, kind: 'EXCLUDE', text: 'Somebody', createdAt: moment, ...guest },
        });
        await prisma.agendaAmendment.create({
          data: { eventId, userId: 'delegate_nl', text: 'More time', createdAt: moment },
        });
        await prisma.delegation.create({
          data: {
            eventId,
            organisationId: organisations[index]?.id ?? '',
            updatedAt: moment,
          },
        });
      }
      return { open, sessions };
    };

    it('goes 30 days after administrators were told, and the rest stays', async () => {
      const { prisma } = bundle.prismaHandle;
      const { open, sessions } = await fill();

      expect(await run(0)).toMatchObject({ applications: 0 });
      expect(emails()).toMatchObject([
        { to: 'admin@esn.org', templateKey: 'notify-data-deletion' },
      ]);
      expect(emails()[0]?.variables.detail).toBe(
        "1 application, 2 IP addresses of voters, 1 e-mail address in a voter list, 1 registration of delegates, 1 entry in a speakers' list, 1 point of order, 1 amendment to an agenda",
      );
      const { notifications } = await expectOk(admin<NotificationListDto>('GET', '/notifications'));
      expect(notifications).toMatchObject([{ event: 'data.deletion' }]);
      expect((await settings()).personalDataDeletionFrom).toBe(inDays(30).toISOString());

      await run(29);
      expect(await prisma.application.count()).toBe(2);
      expect(emails()).toHaveLength(1);

      expect(await run(30)).toEqual({
        applications: 1,
        voterAddresses: 2,
        voterEmails: 1,
        delegations: 1,
        speakerRequests: 1,
        motions: 1,
        agendaAmendments: 1,
      });
      expect(await prisma.application.findMany({ select: { opportunityId: true } })).toEqual([
        { opportunityId: open },
      ]);
      const tickets = await prisma.votingTicket.findMany();
      const kept = (id: string | undefined) => {
        const ticket = tickets.find(({ sessionId }) => sessionId === id);
        return [ticket?.ipAddress, ticket?.holderEmail, ticket?.holderUserId];
      };
      expect(sessions.map(kept)).toEqual([
        [null, null, 'delegate_nl'],
        [null, 'nl@example.org', 'delegate_nl'],
        ['192.0.2.1', 'nl@example.org', 'delegate_nl'],
      ]);
      const last = await prisma.activityLogEntry.findFirst({ orderBy: { seq: 'desc' } });
      expect(last).toMatchObject({ action: 'settings.oldDataDeleted', actorKind: 'SYSTEM' });
      expect(last?.details).toContain('1 application');
      expect(await run(31)).toMatchObject({ applications: 0, voterAddresses: 0 });
    });

    it('says nothing while nothing is old', async () => {
      await applyToOpportunity();
      await run(0);
      expect(emails()).toEqual([]);
      expect((await settings()).personalDataDeletionFrom).toBeNull();
      const postpone = await admin<ErrorBody>('POST', '/configurations/postpone-deletion');
      expect([postpone.status, postpone.body.error.code]).toEqual([409, 'NOTHING_TO_POSTPONE']);
    });

    it('stays three months longer when an administrator postpones it, with a new warning', async () => {
      await fill();
      await run(0);
      const { personalDataDeletionFrom } = await expectOk(
        admin<AdminConfiguration>('POST', '/configurations/postpone-deletion'),
      );
      const until = Math.round(
        (new Date(personalDataDeletionFrom ?? 0).getTime() - now.getTime()) / DAY,
      );
      expect(until).toBeGreaterThan(117);
      expect(until).toBeLessThan(123);

      expect(await run(until - 31)).toMatchObject({ applications: 0 });
      expect(emails()).toHaveLength(1);
      expect(await run(until - 29)).toMatchObject({ applications: 0 });
      expect(emails()).toHaveLength(2);
      expect(await run(until - 2)).toMatchObject({ applications: 0 });
      expect(await run(until + 2)).toMatchObject({ applications: 1 });
    });

    it('stays from two weeks before an assembly until 90 days after it', async () => {
      await fill();
      const startsOn = new Date(`${inDays(40).toISOString().slice(0, 10)}T00:00:00.000Z`);
      await bundle.prismaHandle.prisma.gaEvent.create({ data: { name: 'Next GA', startsOn } });
      await run(-10);
      expect(await run(30)).toMatchObject({ applications: 0 });
      expect(await run(128)).toMatchObject({ applications: 0 });
      expect(await run(131)).toMatchObject({ applications: 1 });
    });
  });
});
