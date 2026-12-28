import type { AgendaDto, NotificationListDto, ProposalDto, QuestionDto } from '@ga-app/shared';
import { createGaEventRow, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { publishProposal, submitProposal } from '../setup/proposals.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import {
  createLiveTopic,
  createStandardTopic,
  createTopicContext,
  type TopicContext,
} from '../setup/topics.js';
import { createVote, seatOf } from '../setup/voting.js';

interface ErrorBody {
  error: { code: string };
}

describe('Following and notifications', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let nl: ApiClient;
  let it_: ApiClient;
  let context: TopicContext;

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
    [admin, nl, it_] = (await Promise.all(
      ['admin', 'delegate_nl', 'delegate_it'].map((id) => apiAs(bundle, id)),
    )) as [ApiClient, ApiClient, ApiClient];
    context = await createTopicContext(admin);
  });

  const inbox = (client: ApiClient) =>
    expectOk(client<NotificationListDto>('GET', '/notifications'));
  const events = async (client: ApiClient) =>
    (await inbox(client)).notifications.map(({ event, count }) => `${event} x${count}`).sort();
  const follow = (client: ApiClient, type: string, id: string) =>
    client<ErrorBody>('PUT', `/notifications/follows/${type}/${id}`);
  const ask = (client: ApiClient, topicId: string) =>
    expectOk(
      client<QuestionDto>('POST', `/topics/${topicId}/questions`, {
        summary: 'Secret plans?',
        text: 'What will you do?',
      }),
    );
  const newProposal = async (parentId: string | null = null) =>
    submitProposal(admin, {
      eventId: context.eventId,
      parentId,
      ...(parentId ? { proposedText: 'Documents are sent 45 days before.' } : {}),
    });

  it('tells followers about a topic, but not who did it and not the person who did it', async () => {
    const topic = await createStandardTopic(admin, context);
    await expectOk(follow(nl, 'topic', topic.id));
    await expectOk(follow(it_, 'topic', topic.id));

    const question = await ask(nl, topic.id);
    expect(await inbox(nl)).toEqual({ notifications: [], unreadCount: 0 });
    const list = await inbox(it_);
    expect(list.unreadCount).toBe(1);
    expect(list.notifications[0]).toMatchObject({
      event: 'topic.question',
      title: topic.name,
      path: `/topics/${topic.id}`,
      isRead: false,
    });
    expect(JSON.stringify(list)).not.toMatch(/delegate_nl|Secret plans/);

    await expectOk(
      it_('POST', `/topics/${topic.id}/questions/${question.id}/answers`, { text: 'A lot' }),
    );
    expect(await events(nl)).toEqual(['topic.answer x1']);
    expect(await inbox(admin)).toMatchObject({ unreadCount: 0 });
  });

  it('keeps many of the same in one unread line, and starts a new one after reading', async () => {
    const topic = await createStandardTopic(admin, context);
    await expectOk(follow(it_, 'topic', topic.id));
    await Promise.all([1, 2, 3, 4].map(() => ask(nl, topic.id)));
    expect(await events(it_)).toEqual(['topic.question x4']);

    const [first] = (await inbox(it_)).notifications;
    const ids = [first?.id];
    // Somebody else cannot read it for them.
    await expectOk(nl('POST', '/notifications/read', { ids }));
    expect((await inbox(it_)).unreadCount).toBe(1);
    const read = await expectOk(it_<NotificationListDto>('POST', '/notifications/read', { ids }));
    expect(read.unreadCount).toBe(0);
    await ask(nl, topic.id);
    expect(await events(it_)).toEqual(['topic.question x1', 'topic.question x4']);
    await expectOk(it_('POST', '/notifications/read', {}));
    expect((await inbox(it_)).unreadCount).toBe(0);
  });

  it('reports a changed text once, and says nothing about dates, drafts or live messages', async () => {
    const topic = await createStandardTopic(admin, context);
    await expectOk(follow(nl, 'topic', topic.id));
    const update = (body: object) => expectOk(admin('PUT', `/topics/${topic.id}`, body));
    await update({ name: topic.name, content: topic.content });
    await update({ acceptAnswersUntil: new Date(Date.now() + 86_400_000).toISOString() });
    expect(await events(nl)).toEqual([]);
    await update({ content: '<p>New text</p>' });
    expect(await events(nl)).toEqual(['topic.changed x1']);
    await update({ publishedSince: null, content: '<p>Not ready</p>' });
    await update({ content: '<p>Still not ready</p>' });
    expect(await events(nl)).toEqual(['topic.changed x1']);
    expect((await follow(it_, 'topic', topic.id)).status).toBe(404);

    const live = await createLiveTopic(admin, context);
    await expectOk(follow(it_, 'topic', live.id));
    await expectOk(
      nl('POST', `/topics/${live.id}/messages`, {
        type: 'QUESTION',
        summary: 'Anonymous?',
        text: '',
        anonymous: true,
      }),
    );
    expect(await events(it_)).toEqual([]);
    await expectOk(admin('POST', `/topics/${live.id}/close`));
    await expectOk(admin('POST', `/topics/${live.id}/close`));
    await expectOk(admin('POST', `/topics/${live.id}/open`));
    expect(await events(it_)).toEqual(['topic.closed x1', 'topic.opened x1']);
  });

  it('follows a proposal through amendments and the decision', async () => {
    const waiting = await newProposal();
    expect((await follow(nl, 'proposal', waiting.id)).body.error.code).toBe(
      'FOLLOW_TARGET_NOT_FOUND',
    );
    const proposal = await publishProposal(admin, waiting);
    await expectOk(follow(nl, 'proposal', proposal.id));

    const draft = await newProposal(proposal.id);
    expect(await events(nl)).toEqual([]);
    const amendment = await publishProposal(admin, draft);
    const decide = (id: string, outcome: string | null) =>
      expectOk(admin<ProposalDto>('PUT', `/proposals/${id}/decision`, { outcome }));
    await decide(amendment.id, 'REJECTED');
    await decide(proposal.id, 'ADOPTED');
    await decide(proposal.id, 'ADOPTED');
    expect(await events(nl)).toEqual([
      'proposal.adopted x1',
      'proposal.amended x1',
      'proposal.amendmentDecided x1',
    ]);

    await expectOk(nl('DELETE', `/notifications/follows/proposal/${proposal.id}`));
    await decide(proposal.id, 'REJECTED');
    expect(await events(nl)).toHaveLength(3);
  });

  it('leads from a withdrawn proposal to the list, because the page is gone', async () => {
    const proposal = await publishProposal(admin, await newProposal());
    await expectOk(follow(nl, 'proposal', proposal.id));
    await expectOk(admin('POST', `/proposals/${proposal.id}/withdraw`));
    expect((await inbox(nl)).notifications).toMatchObject([
      { event: 'proposal.withdrawn', path: `/proposals?event=${context.eventId}` },
    ]);
  });

  it('tells who has a seat when voting opens, also when they take over a seat', async () => {
    const session = await createVote(admin, {
      seats: [
        { voterIdentifier: 'NL-1', label: 'NL', holderUserId: 'delegate_nl' },
        { voterIdentifier: 'NL-2', label: 'NL proxy', holderUserId: 'delegate_nl' },
        { voterIdentifier: 'G', label: 'Guest', isGuest: true },
      ],
    });
    expect(await events(nl)).toEqual(['voting.opened x1']);
    expect(await events(it_)).toEqual([]);

    const seat = seatOf(session, 'NL-2');
    await expectOk(
      admin('POST', `/voting-sessions/${session.id}/tickets/${seat}/reassign`, {
        newHolderUserId: 'delegate_it',
        reason: 'Had to leave',
      }),
    );
    expect(await inbox(it_)).toMatchObject({
      notifications: [{ event: 'voting.opened', title: session.name }],
    });
    await expectOk(admin('POST', `/voting-sessions/${session.id}/stop`));
    await expectOk(admin('DELETE', `/voting-sessions/${session.id}`));
    expect(await events(nl)).toEqual([]);
  });

  it('tells who has the floor and who is next', async () => {
    const { id } = await createGaEventRow(bundle.prismaHandle.pool, { name: 'GA' });
    const path = `/agenda/${id}`;
    const { items } = await expectOk(
      admin<AgendaDto>('POST', `${path}/items`, { title: 'Budget' }),
    );
    await expectOk(admin('PUT', path, { isPublished: true }));
    await expectOk(admin('PUT', `${path}/current`, { itemId: items[0]?.id }));
    await expectOk(nl('POST', `${path}/speakers`, { kind: 'QUESTION', title: 'A question' }));
    const { waiting } = await expectOk(
      it_<AgendaDto>('POST', `${path}/speakers`, { kind: 'QUESTION', title: 'A question' }),
    );
    expect(await events(nl)).toEqual([]);

    await expectOk(admin('POST', `${path}/speakers/${waiting[0]?.id}/call`));
    expect(await events(nl)).toEqual(['speaking.floor x1']);
    expect((await inbox(it_)).notifications).toMatchObject([
      { event: 'speaking.next', title: 'Budget', path: `/now?event=${id}` },
    ]);

    // With another question of the same person behind it, "you are next" would only be noise.
    const again = { kind: 'QUESTION', title: 'Another question' };
    await expectOk(it_('POST', `${path}/speakers`, again));
    await expectOk(admin('POST', `${path}/speakers/${waiting[1]?.id}/call`));
    expect((await events(it_)).sort()).toEqual(['speaking.floor x1', 'speaking.next x1']);
  });

  it('tells whoever asked a question that the chair marked it as covered or rejected it', async () => {
    const { id } = await createGaEventRow(bundle.prismaHandle.pool, { name: 'GA' });
    const path = `/agenda/${id}`;
    const { items } = await expectOk(
      admin<AgendaDto>('POST', `${path}/items`, { title: 'Budget' }),
    );
    await expectOk(admin('PUT', path, { isPublished: true }));
    await expectOk(admin('PUT', `${path}/current`, { itemId: items[0]?.id }));
    await expectOk(nl('POST', `${path}/speakers`, { kind: 'QUESTION', title: 'First' }));
    await expectOk(nl('POST', `${path}/speakers`, { kind: 'QUESTION', title: 'Second' }));
    const { waiting } = await expectOk(
      nl<AgendaDto>('POST', `${path}/speakers`, { kind: 'QUESTION', title: 'Third' }),
    );
    const cover = (client: ApiClient, index: number) =>
      client('POST', `${path}/speakers/${waiting[index]?.id}/covered`, { coveredBy: 'Somebody' });
    await expectOk(cover(nl, 0));
    expect(await events(nl)).toEqual([]);
    await expectOk(cover(admin, 1));
    expect((await inbox(nl)).notifications).toMatchObject([
      { event: 'speaking.covered', title: 'Second (Somebody)', path: `/now?event=${id}` },
    ]);
    await expectOk(
      admin('POST', `${path}/speakers/${waiting[2]?.id}/reject`, { reason: 'Not relevant' }),
    );
    // With the reason, because the page forgets it when the next item starts.
    expect((await inbox(nl)).notifications).toContainEqual(
      expect.objectContaining({ event: 'speaking.rejected', title: 'Third (Not relevant)' }),
    );
  });

  it('leaves out what somebody switched off', async () => {
    const topic = await createStandardTopic(admin, context);
    await expectOk(follow(it_, 'topic', topic.id));
    await expectOk(it_('PUT', '/notifications/settings', { muted: ['topics'] }));
    expect(await expectOk(it_('GET', '/notifications/settings'))).toEqual({ muted: ['topics'] });
    await ask(nl, topic.id);
    expect(await events(it_)).toEqual([]);
    await createVote(admin, {
      seats: [{ voterIdentifier: 'IT', label: 'IT', holderUserId: 'delegate_it' }],
    });
    expect(await events(it_)).toEqual(['voting.opened x1']);
  });

  it('forgets a deleted topic, and cannot follow in a part that is switched off', async () => {
    const topic = await createStandardTopic(admin, context);
    await expectOk(follow(it_, 'topic', topic.id));
    await ask(nl, topic.id);
    await bundle.deps.prisma.appConfiguration.update({
      where: { id: 1 },
      data: { hideQATopics: true },
    });
    expect((await follow(nl, 'topic', topic.id)).body.error.code).toBe('MODULE_DISABLED');
    await bundle.deps.prisma.appConfiguration.update({
      where: { id: 1 },
      data: { hideQATopics: false },
    });
    await expectOk(admin('DELETE', `/topics/${topic.id}`));
    expect(await events(it_)).toEqual([]);
    expect(await bundle.deps.prisma.follow.count()).toBe(0);
  });
});
