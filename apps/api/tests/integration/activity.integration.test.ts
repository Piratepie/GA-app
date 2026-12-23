import type {
  ActivityCheckDto,
  ActivityEntryDto,
  ActivityListDto,
  AdminConfiguration,
  LiveMessageDto,
  NationalOrganisationDto,
  OpportunityDto,
  PermissionRoleDto,
} from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createLiveTopic, createStandardTopic, createTopicContext } from '../setup/topics.js';
import { choicesFor, createVote, inMinutes, seatOf } from '../setup/voting.js';

describe('Activity log (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let nl: ApiClient;
  /** Nothing can empty the log, so each test looks only at what came after its start. */
  let start = 0;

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
    [admin, nl] = await Promise.all([apiAs(bundle, 'admin'), apiAs(bundle, 'delegate_nl')]);
    await markStart();
  });

  const markStart = async () => {
    const last = await bundle.prismaHandle.prisma.activityLogEntry.aggregate({
      _max: { seq: true },
    });
    start = last._max.seq ?? 0;
  };

  /** Oldest first. */
  const entries = async (query = ''): Promise<ActivityEntryDto[]> => {
    const list = await expectOk(admin<ActivityListDto>('GET', `/activity?pageSize=100${query}`));
    return list.entries.filter((entry) => entry.seq > start).reverse();
  };
  const actions = async () => (await entries()).map((entry) => entry.action);
  const check = (query = '') => expectOk(admin<ActivityCheckDto>('GET', `/activity/check${query}`));
  const rawLog = async () =>
    JSON.stringify(
      await bundle.prismaHandle.prisma.activityLogEntry.findMany({ where: { seq: { gt: start } } }),
    );

  /** Does something the database refuses, the way only somebody with full access to it can. */
  const tamper = async (sql: string) => {
    const client = await bundle.prismaHandle.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('ALTER TABLE activity_log DISABLE TRIGGER USER');
      await client.query(sql);
      await client.query('ALTER TABLE activity_log ENABLE TRIGGER USER');
      await client.query('COMMIT');
    } finally {
      client.release();
    }
  };

  describe('what is written down', () => {
    it('says who changed what, from what to what', async () => {
      const context = await createTopicContext(admin);
      const topic = await createStandardTopic(admin, context);
      await markStart();
      await expectOk(
        admin('PUT', `/topics/${topic.id}`, {
          name: 'Candidate for president',
          content: topic.content,
          categoryId: context.categoryId,
          eventId: context.eventId,
          publishedSince: topic.publishedSince,
          subjects: [{ type: 'USER', userId: 'delegate_it' }],
        }),
      );
      const [entry] = await entries();
      expect(entry).toMatchObject({
        action: 'topics.changed',
        actorKind: 'ADMIN',
        actor: { id: 'admin' },
        details: { label: 'Candidate for president' },
      });
      expect(entry?.details?.changes).toEqual([
        { field: 'name', from: 'Candidate for treasurer', to: 'Candidate for president' },
      ]);
    });

    it('keeps the name of what was deleted', async () => {
      const topic = await createStandardTopic(admin, await createTopicContext(admin));
      await markStart();
      await expectOk(admin('DELETE', `/topics/${topic.id}`));
      expect(await entries()).toMatchObject([
        { action: 'topics.deleted', details: { label: 'Candidate for treasurer' } },
      ]);
    });

    it('shows what changed in a whole list', async () => {
      const created = await expectOk(
        admin<NationalOrganisationDto>('POST', '/national-organisations', {
          code: 'ZZ',
          name: 'Testland',
          sectionCount: 1,
          hasVotingRight: true,
        }),
      );
      await markStart();
      await expectOk(
        admin('PUT', '/national-organisations/values', {
          organisations: [{ id: created.id, sectionCount: 2, hasVotingRight: false }],
        }),
      );
      expect((await entries())[0]).toMatchObject({
        action: 'organisations.listChanged',
        details: {
          changes: [
            {
              field: 'organisations',
              added: ['Testland (ZZ), 2 × Section, no vote'],
              removed: ['Testland (ZZ), 1 × Section'],
            },
          ],
        },
      });
      await expectOk(admin('DELETE', `/national-organisations/${created.id}`));
    });

    it('leaves out what was refused or failed', async () => {
      expect((await nl('POST', '/categories', { name: 'X', color: 'ESNcyan' })).status).toBe(403);
      expect((await admin('POST', '/categories', { name: '' })).status).toBe(400);
      expect((await admin('DELETE', '/permission-roles/no-such-role')).status).toBe(404);
      expect(await entries()).toEqual([]);
    });

    it('says who got rights, apart from the other settings', async () => {
      const config = await expectOk(admin<AdminConfiguration>('GET', '/configurations'));
      await expectOk(
        admin('PUT', '/configurations', {
          ...config,
          appTitle: 'GA 2027',
          administrators: [...config.administrators, 'delegate_it'],
        }),
      );
      const [access, settings] = await entries();
      expect(access).toMatchObject({
        action: 'access.changed',
        details: {
          people: [{ id: 'delegate_it' }],
          changes: [{ field: 'administrators', added: ['delegate_it'], removed: [] }],
        },
      });
      expect(settings?.action).toBe('settings.changed');
      expect(settings?.details?.changes).toEqual([
        { field: 'appTitle', from: config.appTitle, to: 'GA 2027' },
      ]);

      await markStart();
      const same = await expectOk(admin<AdminConfiguration>('GET', '/configurations'));
      await expectOk(admin('PUT', '/configurations', same));
      expect(await entries()).toEqual([]);
    });

    it('marks what somebody does with a role, and what they do as a member', async () => {
      const context = await createTopicContext(admin);
      const topic = await createStandardTopic(admin, context);
      await markStart();
      const question = { summary: 'Why?', text: 'Please tell' };
      await expectOk(nl('POST', `/topics/${topic.id}/questions`, question));
      await expectOk(
        admin<PermissionRoleDto>('POST', '/permission-roles', {
          name: 'Categories team',
          permissions: ['categories.manage'],
          members: ['delegate_nl'],
        }),
      );
      await expectOk(nl('POST', '/categories', { name: 'By NL', color: 'ESNcyan' }));
      expect(await entries()).toMatchObject([
        { action: 'topics.questionAsked', actorKind: 'MEMBER', details: { label: 'Why?' } },
        {
          action: 'roles.created',
          actorKind: 'ADMIN',
          details: { people: [{ id: 'delegate_nl' }] },
        },
        { action: 'categories.created', actorKind: 'ROLE', actor: { id: 'delegate_nl' } },
      ]);
      expect((await entries('&who=ELEVATED')).map((entry) => entry.action)).toEqual([
        'roles.created',
        'categories.created',
      ]);
    });

    it('records signing in only for people who can do more than a member', async () => {
      await expectOk(admin('POST', '/auth/dev/login', { userId: 'delegate_nl' }));
      expect(await entries()).toEqual([]);
      await expectOk(admin('POST', '/auth/dev/login', { userId: 'admin' }));
      expect(await actions()).toEqual(['account.signedIn']);
    });

    it('records who opens applications of others once an hour, and every export', async () => {
      const opportunity = await expectOk(
        admin<OpportunityDto>('POST', '/opportunities', {
          name: 'Treasurer',
          publishedSince: inMinutes(-1),
        }),
      );
      const url = `/opportunities/${opportunity.id}/applications`;
      await expectOk(nl('POST', url, { motivation: 'A very private motivation' }));
      await markStart();
      await expectOk(nl('GET', url));
      for (let i = 0; i < 2; i += 1) {
        await expectOk(admin('GET', url));
        await expectOk(admin('GET', `${url}/export`));
      }
      expect(await actions()).toEqual([
        'opportunities.applicationsViewed',
        'opportunities.applicationsExported',
        'opportunities.applicationsExported',
      ]);
      expect(await rawLog()).not.toContain('private motivation');
    });

    it('writes the same for many things at once, in one unbroken chain', async () => {
      await Promise.all(
        Array.from({ length: 40 }, (_, i) =>
          expectOk(admin('POST', '/categories', { name: `Many ${i}`, color: 'ESNcyan' })),
        ),
      );
      expect(await entries()).toHaveLength(40);
      expect(await check()).toMatchObject({ isIntact: true, brokenAt: null });
    });
  });

  describe('what must stay secret', () => {
    it('INVARIANT: a secret vote leaves no trace of who voted, when, or for what', async () => {
      const vote = await createVote(admin, {
        seats: [{ voterIdentifier: 'NL', label: 'ESN Netherlands', holderUserId: 'delegate_nl' }],
      });
      await markStart();
      await expectOk(
        nl('POST', `/voting-sessions/${vote.id}/vote`, {
          ticketId: seatOf(vote, 'NL'),
          idempotencyKey: 'a-key-that-is-long-enough',
          choices: choicesFor(vote, 0),
        }),
      );
      expect(await rawLog()).toBe('[]');

      // Ending, publishing and deleting it says nothing about totals or voters who voted either.
      await expectOk(admin('POST', `/voting-sessions/${vote.id}/check-early-end`));
      await expectOk(admin('GET', `/voting-sessions/${vote.id}/results/export`));
      await expectOk(admin('POST', `/voting-sessions/${vote.id}/publish-results`));
      await expectOk(admin('DELETE', `/voting-sessions/${vote.id}`));
      expect(await actions()).toEqual([
        'voting.endedEarly',
        'voting.resultsExported',
        'voting.resultsPublished',
        'voting.deleted',
      ]);
      const log = await rawLog();
      expect(log).not.toContain('delegate_nl');
      expect(log).not.toMatch(/votedAt|totalWeight|guestCode|qrSecret/i);
      for (const option of vote.ballots.flatMap((ballot) => ballot.options)) {
        expect(log).not.toContain(option.id);
      }
    });

    it('INVARIANT: nothing helps to find out who wrote an anonymous message', async () => {
      const topic = await createLiveTopic(admin, await createTopicContext(admin));
      const url = `/topics/${topic.id}/messages`;
      const post = (anonymous: boolean) =>
        expectOk(
          nl<LiveMessageDto>('POST', url, {
            type: 'QUESTION',
            summary: 'Secret question',
            text: '',
            anonymous,
          }),
        );
      await markStart();
      const [deletedByAuthor, finishedByAuthor] = [await post(true), await post(true)];
      await expectOk(nl('DELETE', `${url}/${deletedByAuthor.id}`));
      await expectOk(nl('POST', `${url}/${finishedByAuthor.id}/mark-complete`));
      expect(await entries()).toEqual([]);

      // A moderator is in the log, but not whose message it was, also when that person is banned.
      await expectOk(admin('POST', `${url}/${finishedByAuthor.id}/delete-and-ban`));
      expect(await actions()).toEqual(['topics.messageDeletedAndBanned']);
      expect(await rawLog()).not.toMatch(/delegate_nl|Secret question/);
    });

    it('does show who signed a message', async () => {
      const topic = await createLiveTopic(admin, await createTopicContext(admin));
      await markStart();
      const url = `/topics/${topic.id}/messages`;
      const input = { type: 'QUESTION', summary: 'Mine', text: '', anonymous: false };
      const message = await expectOk(nl<LiveMessageDto>('POST', url, input));
      await expectOk(admin('DELETE', `${url}/${message.id}`));
      expect(await entries()).toMatchObject([
        { action: 'topics.messagePosted', actor: { id: 'delegate_nl' } },
        { action: 'topics.messageDeleted', details: { people: [{ id: 'delegate_nl' }] } },
      ]);
    });
  });

  describe('nobody can change it', () => {
    beforeEach(async () => {
      for (const name of ['One', 'Two', 'Three']) {
        await expectOk(admin('POST', '/categories', { name, color: 'ESNcyan' }));
      }
    });

    it('the database refuses to change, delete or empty it', async () => {
      const { pool } = bundle.prismaHandle;
      for (const sql of [
        `UPDATE activity_log SET action = 'topics.created'`,
        `UPDATE activity_log SET actor_id = 'delegate_it'`,
        `UPDATE activity_log SET details = NULL`,
        'DELETE FROM activity_log',
        'TRUNCATE activity_log',
      ]) {
        await expect(pool.query(sql), sql).rejects.toThrow('cannot be changed');
      }
    });

    it('finds the entry that somebody with full access to the database changed', async () => {
      const seq = start + 2;
      const { rows } = await bundle.prismaHandle.pool.query(
        'SELECT actor_id, details FROM activity_log WHERE seq = $1',
        [seq],
      );
      expect(await check()).toMatchObject({ isIntact: true });
      await tamper(`UPDATE activity_log SET actor_id = 'delegate_it' WHERE seq = ${seq}`);
      expect(await check()).toMatchObject({ isIntact: false, brokenAt: seq, fingerprint: null });
      await tamper(`UPDATE activity_log SET actor_id = '${rows[0].actor_id}' WHERE seq = ${seq}`);
      expect(await check()).toMatchObject({ isIntact: true });

      await tamper(`UPDATE activity_log SET details = '{}' WHERE seq = ${seq}`);
      expect(await check()).toMatchObject({ isIntact: false, brokenAt: seq });
      await tamper(`UPDATE activity_log SET details = '${rows[0].details}' WHERE seq = ${seq}`);
      expect(await check()).toMatchObject({ isIntact: true });
    });

    it('shows with a saved fingerprint that the newest entries were cut off', async () => {
      const { fingerprint } = await check();
      expect(await check(`?fingerprint=${fingerprint}`)).toMatchObject({
        match: { seq: start + 3 },
      });
      await tamper(`DELETE FROM activity_log WHERE seq = ${start + 3}`);
      // What is left is a valid chain, so only the fingerprint can tell.
      expect(await check(`?fingerprint=${fingerprint}`)).toMatchObject({
        isIntact: true,
        match: null,
      });
    });

    it('says so in the log when something could not be written down', async () => {
      const { pool } = bundle.prismaHandle;
      await pool.query('ALTER TABLE activity_log RENAME TO activity_log_away');
      try {
        await expectOk(admin('POST', '/categories', { name: 'Lost', color: 'ESNcyan' }));
      } finally {
        await pool.query('ALTER TABLE activity_log_away RENAME TO activity_log');
      }
      await markStart();
      await expectOk(admin('POST', '/categories', { name: 'Found', color: 'ESNcyan' }));
      expect(await entries()).toMatchObject([
        { action: 'log.missed', actorKind: 'SYSTEM', details: { count: 1 } },
        { action: 'categories.created', details: { label: 'Found' } },
      ]);
    });
  });

  describe('personal data', () => {
    it('forgets a removed member, but not what they did with extra rights', async () => {
      const topic = await createStandardTopic(admin, await createTopicContext(admin));
      await markStart();
      const question = { summary: 'Why?', text: 'Please tell' };
      await expectOk(nl('POST', `/topics/${topic.id}/questions`, question));
      const role = await expectOk(
        admin<PermissionRoleDto>('POST', '/permission-roles', {
          name: 'Categories team',
          permissions: ['categories.manage'],
          members: ['delegate_nl'],
        }),
      );
      await expectOk(nl('POST', '/categories', { name: 'By NL', color: 'ESNcyan' }));
      await expectOk(admin('DELETE', `/permission-roles/${role.id}`));
      await expectOk(admin('DELETE', '/users/delegate_nl'));

      expect(await entries()).toMatchObject([
        { action: 'topics.questionAsked', actor: null },
        { action: 'roles.created', actor: { id: 'admin' }, details: null },
        { action: 'categories.created', actor: { id: 'delegate_nl' } },
        { action: 'roles.deleted', actor: { id: 'admin' }, details: null },
        { action: 'access.memberRemoved', actor: { id: 'admin' }, details: { people: [] } },
      ]);
      expect(await check()).toMatchObject({ isIntact: true });
    });

    it('takes out names and details after the period in the settings, and says that it did', async () => {
      await expectOk(admin('POST', '/categories', { name: 'Old', color: 'ESNcyan' }));
      const future = new Date();
      future.setUTCMonth(future.getUTCMonth() + 35);
      expect(await bundle.deps.activity.removeOldPersonalData(future)).toBe(0);
      future.setUTCMonth(future.getUTCMonth() + 2);
      expect(await bundle.deps.activity.removeOldPersonalData(future)).toBeGreaterThan(0);
      expect(await entries()).toMatchObject([
        { action: 'categories.created', actor: null, details: null },
        { action: 'log.personalDataRemoved', actorKind: 'SYSTEM' },
      ]);
      expect(await check()).toMatchObject({ isIntact: true });
    });

    it('does not accept a period short enough to hide something', async () => {
      const config = await expectOk(admin<AdminConfiguration>('GET', '/configurations'));
      const save = (activityLogMonths: number) =>
        admin('PUT', '/configurations', { ...config, activityLogMonths });
      expect((await save(1)).status).toBe(400);
      expect((await save(24)).status).toBe(200);
    });
  });

  describe('reading it', () => {
    it('is for administrators and the Audit Commission', async () => {
      expect((await nl('GET', '/activity')).status).toBe(403);
      const { roles } = await expectOk(
        admin<{ roles: PermissionRoleDto[] }>('GET', '/permission-roles'),
      );
      const audit = roles.find((role) => role.name === 'Audit Commission');
      expect(audit?.permissions).toContain('activity.view');
      await expectOk(
        admin('PUT', `/permission-roles/${audit?.id}`, { ...audit, members: ['delegate_nl'] }),
      );
      expect((await nl('GET', '/activity')).status).toBe(200);
      await expectOk(admin('PUT', `/permission-roles/${audit?.id}`, { ...audit, members: [] }));
    });

    it('finds entries by person, by name of the thing, by area and by period', async () => {
      const name = `Budget "${Math.random()}"`;
      await expectOk(admin('POST', '/categories', { name, color: 'ESNcyan' }));
      const count = async (query: string) => (await entries(query)).length;
      expect(await count(`&search=${encodeURIComponent(name.toLowerCase())}`)).toBe(1);
      expect(await count('&search=admin')).toBe(1);
      expect(await count('&search=nobody-with-this-name')).toBe(0);
      expect(await count('&area=categories')).toBe(1);
      expect(await count('&area=voting')).toBe(0);
      expect(await count(`&from=${inMinutes(-1)}&until=${inMinutes(1)}`)).toBe(1);
      expect(await count(`&until=${inMinutes(-1)}`)).toBe(0);
    });
  });
});
