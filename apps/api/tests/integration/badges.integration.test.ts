import {
  type AgendaDto,
  AUTOMATIC_BADGE_IDS,
  type BadgeDto,
  type BadgeProgressDto,
  BUILT_IN_BADGES,
  type LiveMessageDto,
  type PermissionRoleDto,
  type ProposalOutcome,
  type QuestionDto,
  type UserBadgeDto,
} from '@ga-app/shared';
import { createGaEventRow, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ensureDefaults } from '../../src/core/db/defaults.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { publishProposal, submitProposal } from '../setup/proposals.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createLiveTopic, createStandardTopic, createTopicContext } from '../setup/topics.js';
import { choicesFor, createVote, readCheckInCode, seatOf } from '../setup/voting.js';

interface ErrorBody {
  error: { code: string };
}

describe('Automatic badges (PostgreSQL 18)', () => {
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
    await resetDatabase(bundle.prismaHandle.pool);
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

  const earned = async (client: ApiClient) =>
    (await expectOk(client<{ badges: UserBadgeDto[] }>('GET', '/users/me/badges'))).badges
      .map((badge) => badge.badgeId)
      .sort();
  const progress = async (client: ApiClient, badgeId: string) =>
    (await expectOk(client<BadgeProgressDto>('GET', '/users/me/badge-progress'))).progress.find(
      (entry) => entry.badgeId === badgeId,
    )?.count;
  const setRule = (badgeId: string, goal: number | null, isOn = true) =>
    admin<BadgeDto & ErrorBody>('PUT', `/badges/${badgeId}/rule`, { isOn, goal });
  const ask = (client: ApiClient, topicId: string) =>
    expectOk(
      client<QuestionDto>('POST', `/topics/${topicId}/questions`, { summary: 'Why?', text: 'So' }),
    );

  it('has a definition for every automatic badge', () => {
    const ids = BUILT_IN_BADGES.map((badge) => badge.id);
    expect(ids).toEqual(expect.arrayContaining(AUTOMATIC_BADGE_IDS));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('counts towards a goal that administrators can change, and keeps it after a restart', async () => {
    const topic = await createStandardTopic(admin, await createTopicContext(admin));
    await expectOk(setRule('QUESTIONS_MASTER', 2));
    await ensureDefaults(bundle.prismaHandle.prisma);

    await ask(nl, topic.id);
    expect(await progress(nl, 'QUESTIONS_MASTER')).toBe(1);
    expect(await earned(nl)).toEqual(['FIRST_DANCE', 'FIRST_QUESTION']);
    await ask(nl, topic.id);
    expect(await earned(nl)).toContain('QUESTIONS_MASTER');
    expect(await progress(nl, 'QUESTIONS_MASTER')).toBeUndefined();

    await ask(it_, topic.id);
    expect(await earned(it_)).not.toContain('FIRST_DANCE');
    expect((await expectOk(setRule('QUESTIONS_MASTER', null))).automatic?.goal).toBe(10);
    expect(await earned(nl)).toContain('QUESTIONS_MASTER');
  });

  it('gives nothing by itself for a badge that is switched off', async () => {
    const topic = await createStandardTopic(admin, await createTopicContext(admin));
    await expectOk(setRule('FIRST_QUESTION', null, false));
    await ask(nl, topic.id);
    expect(await earned(nl)).toEqual(['FIRST_DANCE']);
  });

  it('refuses rules that make no sense', async () => {
    expect((await setRule('JOKER', 3)).body.error.code).toBe('BADGE_NOT_AUTOMATIC');
    expect((await setRule('FIRST_QUESTION', 3)).body.error.code).toBe('BADGE_GOAL_FIXED');
    expect((await setRule('NOPE', null)).status).toBe(404);
    expect((await setRule('LOVE_GIVER', 0)).status).toBe(400);
  });

  it('rewards answers and the applause of others, not your own', async () => {
    const topic = await createStandardTopic(admin, await createTopicContext(admin));
    await expectOk(setRule('KNOW_IT_ALL', 2));
    await expectOk(setRule('STANDING_OVATION', 1));
    await expectOk(setRule('CROWD_FAVOURITE', 1));
    const [first, second] = [await ask(nl, topic.id), await ask(nl, topic.id)];
    const path = `/topics/${topic.id}/questions`;
    const answer = (questionId: string) =>
      expectOk(it_<{ id: string }>('POST', `${path}/${questionId}/answers`, { text: 'Because' }));

    const { id } = await answer(first.id);
    await answer(first.id);
    await expectOk(it_('POST', `${path}/${first.id}/answers/${id}/claps`));
    expect(await earned(it_)).toEqual(['RISING_STAR']);
    await answer(second.id);
    await expectOk(nl('POST', `${path}/${first.id}/answers/${id}/claps`));
    expect(await earned(it_)).toEqual(['KNOW_IT_ALL', 'RISING_STAR', 'STANDING_OVATION']);

    await expectOk(nl('POST', `${path}/${first.id}/upvotes`));
    expect(await earned(nl)).not.toContain('CROWD_FAVOURITE');
    await expectOk(it_('POST', `${path}/${first.id}/upvotes`));
    expect(await earned(nl)).toContain('CROWD_FAVOURITE');
  });

  it('never gives away who wrote an anonymous message', async () => {
    const topic = await createLiveTopic(admin, await createTopicContext(admin));
    await expectOk(setRule('CROWD_FAVOURITE', 1));
    const post = async (anonymous: boolean) => {
      const { id } = await expectOk(
        nl<LiveMessageDto>('POST', `/topics/${topic.id}/messages`, {
          type: 'QUESTION',
          summary: 'Why?',
          text: '',
          anonymous,
        }),
      );
      await expectOk(it_('POST', `/topics/${topic.id}/messages/${id}/upvotes`));
    };
    await post(true);
    expect(await earned(nl)).toEqual([]);
    expect(await progress(nl, 'CROWD_FAVOURITE')).toBe(0);
    await post(false);
    expect(await earned(nl)).toEqual(['CROWD_FAVOURITE']);
  });

  it('gives a badge for a roll call, but never for taking part in a vote', async () => {
    const seats = ['delegate_nl', 'delegate_it'].map((holderUserId) => ({
      voterIdentifier: holderUserId,
      label: holderUserId,
      holderUserId,
    }));
    const vote = await createVote(admin, { seats });
    await expectOk(
      nl('POST', `/voting-sessions/${vote.id}/vote`, {
        ticketId: seatOf(vote, 'delegate_nl'),
        choices: choicesFor(vote, 0),
        idempotencyKey: crypto.randomUUID(),
      }),
    );
    expect(await earned(nl)).toEqual([]);

    const { id, tickets } = await createVote(admin, { type: 'ROLL_CALL', seats, start: false });
    const code = await readCheckInCode(bundle.prismaHandle.prisma, id);
    await expectOk(nl('POST', `/voting-sessions/${id}/roll-call/check-in`, code));
    expect(await earned(nl)).toEqual(['PRESENT']);

    // Ticked off by hand: only once the list is final.
    const presentSeatIds = tickets.map((seat) => seat.id);
    const save = (publish: boolean) =>
      expectOk(
        admin('POST', `/voting-sessions/${id}/roll-call/results`, { presentSeatIds, publish }),
      );
    await save(false);
    expect(await earned(it_)).toEqual([]);
    await save(true);
    expect(await earned(it_)).toEqual(['PRESENT']);
  });

  it('gives badges for the floor and for a proposal that is published and adopted', async () => {
    const { id: eventId } = await createGaEventRow(bundle.prismaHandle.pool, { name: 'GA' });
    await expectOk(setRule('MIC_CATCHER', 2));
    const path = `/agenda/${eventId}`;
    const { items } = await expectOk(
      admin<AgendaDto>('POST', `${path}/items`, { title: 'Budget' }),
    );
    await expectOk(admin('PUT', path, { isPublished: true }));
    await expectOk(admin('PUT', `${path}/current`, { itemId: items[0]?.id }));
    const speak = async () => {
      const { waiting } = await expectOk(
        nl<AgendaDto>('POST', `${path}/speakers`, { kind: 'QUESTION', title: 'A question' }),
      );
      expect(await progress(nl, 'MIC_CATCHER')).toBeLessThan(2);
      await expectOk(admin('POST', `${path}/speakers/${waiting[0]?.id}/call`));
    };
    await speak();
    expect(await earned(nl)).toEqual(['FIRST_SPEECH']);
    await speak();
    expect(await earned(nl)).toEqual(['FIRST_SPEECH', 'MIC_CATCHER']);

    const proposal = await submitProposal(admin, { eventId });
    expect(await earned(admin)).toEqual([]);
    await publishProposal(admin, proposal);
    expect(await earned(admin)).toEqual(['LAWMAKER']);

    const decide = (outcome: ProposalOutcome) =>
      expectOk(
        admin('PUT', `/proposals/${proposal.id}/decision`, { outcome, votingSessionId: null }),
      );
    await decide('REJECTED');
    expect(await earned(admin)).toEqual(['LAWMAKER']);
    await decide('ADOPTED');
    expect(await earned(admin)).toEqual(['CHANGE_MAKER', 'LAWMAKER']);
  });

  it('gives the badges of a team at login, by the roles in ESN Accounts', async () => {
    const login = async (userId: string) =>
      expect(
        (await (await apiAs(bundle, null))('POST', '/auth/dev/login', { userId })).status,
      ).toBe(200);
    await login('ga_secretary');
    expect(await earned(await apiAs(bundle, 'ga_secretary'))).toEqual([
      'CHAIRING_TEAM',
      'GA_SECRETARY',
    ]);
    await login('admin');
    expect(await earned(admin)).toEqual(['CHAIRING_TEAM', 'GA_ADMINISTRATOR']);
    await login('board_member');
    expect(await earned(await apiAs(bundle, 'board_member'))).toEqual(['INTERNATIONAL_BOARD']);
    await login('delegate_nl');
    expect(await earned(nl)).toEqual([]);
    // The real ESN Accounts writes the names with a capital
    await bundle.prismaHandle.prisma.user.update({
      where: { id: 'delegate_it' },
      data: { roles: ['Local.alumnus', 'International.agmchair'] },
    });
    await login('delegate_it');
    expect(await earned(it_)).toEqual(['CHAIRING_TEAM', 'GA_CHAIR']);
    // The newer login has other names
    await bundle.prismaHandle.prisma.user.update({
      where: { id: 'delegate_nl' },
      data: { roles: ['BODY:ga-chair'] },
    });
    await login('delegate_nl');
    expect(await earned(nl)).toEqual(['CHAIRING_TEAM', 'GA_CHAIR']);
  });

  it('gives the badge of a team to members an administrator adds, and it stays afterwards', async () => {
    const setMembers = async (id: string, members: string[]) => {
      const { roles } = await expectOk(
        admin<{ roles: PermissionRoleDto[] }>('GET', '/permission-roles'),
      );
      const role = roles.find((entry) => entry.id === id);
      if (!role) throw new Error(`No role ${id}`);
      const { name, permissions } = role;
      await expectOk(admin('PUT', `/permission-roles/${id}`, { name, permissions, members }));
    };
    const teams = {
      'role-organising-committee': 'ORGANISING_COMMITTEE',
      'role-arbitration-board': 'ARBITRATION_BOARD',
      'role-audit-commission': 'AUDIT_COMMISSION',
      'role-scrutineer': 'SCRUTINEER',
    };
    for (const id of Object.keys(teams)) await setMembers(id, ['delegate_nl']);
    expect(await earned(nl)).toEqual(Object.values(teams).sort());
    for (const id of Object.keys(teams)) await setMembers(id, []);
    expect(await earned(nl)).toEqual(Object.values(teams).sort());
    expect(await earned(it_)).toEqual([]);
  });

  it('counts votes for their scrutineers once the results are published, and nothing for voters', async () => {
    await expectOk(setRule('MASTER_COUNTER', 2));
    const seats = [{ voterIdentifier: 'it', label: 'IT', holderUserId: 'delegate_it' }];
    const runVote = async (type: 'FORM_SECRET' | 'IMMEDIATE') => {
      const isForm = type === 'FORM_SECRET';
      const vote = await createVote(admin, {
        type,
        seats,
        scrutineers: ['delegate_nl'],
        start: isForm,
      });
      const path = `/voting-sessions/${vote.id}`;
      if (!isForm) {
        await expectOk(
          admin('POST', `${path}/immediate-results`, {
            participantSeatIds: [],
            ballotCounts: [],
            publish: true,
          }),
        );
        return;
      }
      await expectOk(admin('POST', `${path}/stop`));
      expect(await earned(nl)).toEqual([]);
      await expectOk(admin('POST', `${path}/publish-results`));
    };
    await runVote('FORM_SECRET');
    expect(await earned(nl)).toEqual(['SCRUTINEER']);
    expect(await progress(nl, 'MASTER_COUNTER')).toBe(1);
    await runVote('IMMEDIATE');
    expect(await earned(nl)).toEqual(['MASTER_COUNTER', 'SCRUTINEER']);
    expect(await earned(it_)).toEqual([]);
  });
});
