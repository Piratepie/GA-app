import type { AdminConfiguration, TopicDto } from '@ga-app/shared';
import { createUserRow, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { completeLogin } from '../../src/core/auth/service.js';
import { removeUnusedAccounts } from '../../src/features/users/unused-accounts.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createStandardTopic, createTopicContext } from '../setup/topics.js';
import { createVote, inMinutes } from '../setup/voting.js';

const DAY = 24 * 60 * 60_000;

describe('Accounts and own data (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;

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
    bundle.jobQueue.emailJobs.length = 0;
    admin = await apiAs(bundle, 'admin');
  });

  describe('that nobody uses', () => {
    const now = new Date();
    const run = (days = 0) =>
      removeUnusedAccounts(bundle.deps, new Date(now.getTime() + days * DAY));
    const told = () => bundle.jobQueue.emailJobs.map(({ to }) => to);
    const ids = async () => {
      const users = await bundle.prismaHandle.prisma.user.findMany({
        where: { id: { startsWith: 'old_' } },
        orderBy: { id: 'asc' },
      });
      return users.map(({ id }) => id);
    };
    /** Did not sign in for four years. */
    const addOld = async (name: string, data: { isAdmin?: boolean; isBanned?: boolean } = {}) => {
      const id = `old_${name}`;
      const { prisma, pool } = bundle.prismaHandle;
      await createUserRow(pool, { id, email: `${id}@example.org`, ...data });
      await prisma.user.update({
        where: { id },
        data: { lastLoginAt: new Date(now.getTime() - 4 * 365 * DAY) },
      });
      return id;
    };

    beforeEach(async () => {
      await bundle.prismaHandle.prisma.user.updateMany({ data: { lastLoginAt: now } });
    });

    it('go 30 days after an e-mail, except for those that have to stay', async () => {
      await addOld('member');
      await addOld('admin', { isAdmin: true });
      await addOld('banned', { isBanned: true });
      await apiAs(bundle, await addOld('active'));
      const voter = await addOld('voter');
      const session = await createVote(admin, {
        seats: [{ voterIdentifier: 'NL', label: 'ESN Netherlands', holderUserId: voter }],
      });
      await bundle.prismaHandle.prisma.session.updateMany({
        where: { userId: 'old_active' },
        data: { expiresAt: new Date(now.getTime() + 60 * DAY) },
      });
      await bundle.prismaHandle.prisma.votingSession.update({
        where: { id: session.id },
        data: { endsAt: new Date(now.getTime() + 60 * DAY) },
      });

      expect(await run()).toBe(0);
      expect(told()).toEqual(['old_member@example.org']);
      expect(await run(29)).toBe(0);
      expect(told()).toHaveLength(1);
      expect(await run(30)).toBe(1);
      expect(await ids()).toEqual(['old_active', 'old_admin', 'old_banned', 'old_voter']);
      const last = await bundle.prismaHandle.prisma.activityLogEntry.findFirst({
        orderBy: { seq: 'desc' },
      });
      expect(last).toMatchObject({
        action: 'access.unusedAccountsRemoved',
        details: '{"count":1}',
      });
    });

    it('stay when their owner signs in again', async () => {
      const id = await addOld('member');
      await run();
      await completeLogin(
        bundle.prismaHandle.prisma,
        bundle.deps.env,
        {
          userId: id,
          email: `${id}@example.org`,
          firstName: 'Back',
          lastName: 'Again',
          roles: [],
          sectionCode: '',
          section: '',
          country: '',
          avatarUrl: null,
        },
        {},
      );
      expect(await run(31)).toBe(0);
      expect(await ids()).toEqual([id]);
      const user = await bundle.prismaHandle.prisma.user.findUniqueOrThrow({ where: { id } });
      expect(user.removalNoticeSentAt).toBeNull();
    });

    it('stay when an administrator switches it off, and around an assembly', async () => {
      const { prisma } = bundle.prismaHandle;
      await addOld('member');
      const config = await expectOk(admin<AdminConfiguration>('GET', '/configurations'));
      expect(config.unusedAccountMonths).toBe(36);
      await run();
      const event = await prisma.gaEvent.create({
        data: { name: 'GA', startsOn: new Date(now.getTime() + 40 * DAY) },
      });
      expect(await run(31)).toBe(0);
      await prisma.gaEvent.delete({ where: { id: event.id } });
      await expectOk(admin('PATCH', '/configurations', { unusedAccountMonths: null }));
      expect(await run(31)).toBe(0);
      expect(await ids()).toEqual(['old_member']);
    });
  });

  it('gives people everything about themselves, and nothing about others', async () => {
    const [nl, it_] = await Promise.all([
      apiAs(bundle, 'delegate_nl'),
      apiAs(bundle, 'delegate_it'),
    ]);
    const topic: TopicDto = await createStandardTopic(admin, await createTopicContext(admin));
    const ask = (client: ApiClient, summary: string) =>
      expectOk(client('POST', `/topics/${topic.id}/questions`, { summary, text: 'Text' }));
    await ask(nl, 'Mine');
    await ask(it_, 'Not mine');
    const opportunity = await expectOk(
      admin<{ id: string }>('POST', '/opportunities', {
        name: 'Treasurer',
        publishedSince: inMinutes(-1),
      }),
    );
    await expectOk(
      nl('POST', `/opportunities/${opportunity.id}/applications`, { motivation: 'Numbers' }),
    );
    await createVote(admin, {
      seats: [{ voterIdentifier: 'NL', label: 'ESN Netherlands', holderUserId: 'delegate_nl' }],
    });

    const data = await expectOk(nl<Record<string, unknown>>('GET', '/users/me/data'));
    expect(data).toMatchObject({
      id: 'delegate_nl',
      questions: [{ summary: 'Mine' }],
      applications: [{ motivation: 'Numbers', opportunity: { name: 'Treasurer' } }],
      heldTickets: [{ label: 'ESN Netherlands' }],
    });
    expect(JSON.stringify(data)).not.toMatch(/Not mine|delegate_it|admin@/);
  });

  it('INVARIANT: the own data names every relation of a member, or this test says why not', async () => {
    const data = await expectOk(
      (await apiAs(bundle, 'delegate_nl'))<Record<string, unknown>>('GET', '/users/me/data'),
    );
    // What somebody did for the organisation; the activity log in the file has these
    const work = ['email_templates', 'published_voting_weights', 'starting_organisation_picks'];
    const { rows } = await bundle.prismaHandle.pool.query<{ table: string }>(
      `SELECT DISTINCT conrelid::regclass::text AS table FROM pg_constraint
       WHERE contype = 'f' AND confrelid = 'users'::regclass`,
    );
    const covered: Record<string, string> = {
      agenda_amendments: 'agendaAmendments',
      answer_claps: 'answerClaps',
      answers: 'answers',
      applications: 'applications',
      calendar_subscriptions: 'calendarSubscription',
      delegation_members: 'delegations',
      delegations: 'submittedDelegations',
      follows: 'follows',
      live_message_reports: 'liveMessageReports',
      live_message_upvotes: 'liveMessageUpvotes',
      live_messages: 'liveMessages',
      media_files: 'ownedMediaFiles',
      motion_objections: 'motionObjections',
      motions: 'motions',
      notifications: 'notifications',
      opportunity_managers: 'managedOpportunities',
      permission_role_members: 'permissionRoles',
      proposals: 'proposals',
      push_devices: 'pushDevices',
      question_upvotes: 'questionUpvotes',
      questions: 'questions',
      region_coordinators: 'coordinatedRegions',
      sessions: 'sessions',
      speaker_requests: 'speakerRequests',
      ticket_holder_changes: 'newHolderChanges',
      topic_subjects: 'topicSubjects',
      user_badges: 'userBadges',
      user_drafts: 'userDrafts',
      voting_helpers: 'helperSessions',
      voting_sessions: 'plannedVotes',
      voting_scrutineers: 'scrutineerSessions',
      voting_tickets: 'heldTickets',
    };
    const missing = rows
      .map(({ table }) => table)
      .filter((table) => !work.includes(table) && !((covered[table] ?? '') in data));
    expect(missing).toEqual([]);
  });
});
