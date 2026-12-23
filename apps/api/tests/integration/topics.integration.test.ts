import type {
  AnswerDto,
  LiveMessageDto,
  QaOverviewDto,
  QuestionDto,
  QuestionsListDto,
  TopicDto,
  TopicsListDto,
} from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { InMemoryJobQueue } from '../../src/core/jobs/queue.js';
import { realtimeChannels } from '../../src/core/realtime/hub.js';
import { sweepTopics } from '../../src/features/topics/jobs.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import {
  createLiveTopic,
  createStandardTopic,
  createTopicContext,
  type TopicContext,
} from '../setup/topics.js';
import { inMinutes } from '../setup/voting.js';

interface ErrorBody {
  error: { code: string };
}

describe('Topics, questions and the live wall (PostgreSQL 18)', () => {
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
    context = await createTopicContext(admin);
    emails().length = 0;
  });

  const emails = () => (bundle.deps.jobs as InMemoryJobQueue).emailJobs;
  const ask = (client: ApiClient, topicId: string, summary = 'Why you?') =>
    client<QuestionDto & ErrorBody>('POST', `/topics/${topicId}/questions`, { summary });
  const post = (client: ApiClient, topicId: string, body: object) =>
    client<LiveMessageDto & ErrorBody>('POST', `/topics/${topicId}/messages`, body);

  /** Back to a draft, with the questions that were asked in the meantime. */
  const unpublish = (id: string) =>
    expectOk(admin('PUT', `/topics/${id}`, { publishedSince: null }));

  describe('topics', () => {
    it('hides drafts and scheduled topics from members', async () => {
      const draft = await createStandardTopic(admin, context, { publishedSince: null });
      const scheduled = await createStandardTopic(admin, context, {
        publishedSince: inMinutes(60),
      });
      for (const { id } of [draft, scheduled]) {
        expect((await nl('GET', `/topics/${id}`)).status).toBe(404);
        expect((await nl('GET', `/topics/${id}/questions`)).status).toBe(404);
        expect((await ask(nl, id)).status).toBe(404);
      }
      expect((await nl<TopicsListDto>('GET', '/topics')).body.total).toBe(0);
      expect((await admin<TopicsListDto>('GET', '/topics')).body.total).toBe(2);
    });

    it('searches titles and contents by stem, whole word and part of a title', async () => {
      await createStandardTopic(admin, context, {
        name: 'Climate plan',
        content: '<p>Our sustainability goals</p>',
      });
      await createStandardTopic(admin, context, { name: 'Vereinsordnung 100%' });
      const find = async (search: string) =>
        (
          await nl<TopicsListDto>('GET', `/topics?search=${encodeURIComponent(search)}`)
        ).body.topics.map((topic) => topic.name);
      expect(await find('sustainable')).toEqual(['Climate plan']);
      expect(await find('ordnung')).toEqual(['Vereinsordnung 100%']);
      expect(await find('0%')).toEqual(['Vereinsordnung 100%']);
      expect(await find('"; DROP TABLE topics; --')).toEqual([]);
    });

    it('cleans the content before storing it', async () => {
      const topic = await createStandardTopic(admin, context, {
        content:
          '<p onclick="x()">Hi</p><script>x()</script><img src="https://tracker.example/a.png">' +
          '<img src="/api/v1/media/images/abc"><a href="javascript:x()">Link</a>',
      });
      expect(topic.content).toBe(
        '<p>Hi</p><img src="/api/v1/media/images/abc" /><a target="_blank" rel="noopener noreferrer">Link</a>',
      );
    });

    it('leaves out fields unchanged on update and copies the setup on duplicate', async () => {
      const topic = await createStandardTopic(admin, context, { content: '<p>Body</p>' });
      const updated = await admin<TopicDto>('PUT', `/topics/${topic.id}`, { name: 'Renamed' });
      expect(updated.body).toMatchObject({
        name: 'Renamed',
        content: '<p>Body</p>',
        publishedSince: topic.publishedSince,
      });
      expect(updated.body.subjects).toHaveLength(1);

      const copy = await admin<TopicDto>('POST', `/topics/${topic.id}/duplicate`);
      expect(copy.body).toMatchObject({ name: 'Renamed (copy)', isDraft: true, numOfQuestions: 0 });
      expect(copy.body.subjects[0]?.userId).toBe('delegate_it');
    });

    it('deletes the drafts of a topic and of its questions with it', async () => {
      const topic = await createStandardTopic(admin, context);
      const question = await ask(nl, topic.id);
      await nl('POST', '/drafts', { type: 'QUESTION', refId: topic.id, text: 'a' });
      await it_('POST', '/drafts', { type: 'ANSWER', refId: question.body.id, text: 'b' });
      expect((await admin('DELETE', `/topics/${topic.id}`)).status).toBe(204);
      expect(await bundle.prismaHandle.prisma.userDraft.count()).toBe(0);
    });

    it('closes topics whose closing time passed, and tells open screens', async () => {
      const topic = await createStandardTopic(admin, context, { willCloseAt: inMinutes(1) });
      const events: string[] = [];
      const unsubscribe = bundle.deps.realtime.subscribe(realtimeChannels.topic(topic.id), {
        send: async (event) => {
          events.push(event);
        },
        close: () => undefined,
      });
      await sweepTopics(bundle.deps, new Date(Date.now() + 120_000));
      unsubscribe();
      const row = await bundle.prismaHandle.prisma.topic.findUniqueOrThrow({
        where: { id: topic.id },
      });
      expect(row.closedAt).not.toBeNull();
      expect(events).toEqual(['topic.updated']);
    });
  });

  describe('questions and answers', () => {
    it('e-mails the subjects about a question and the author about the answer', async () => {
      const topic = await createStandardTopic(admin, context, {
        subjects: [
          { type: 'USER', userId: 'delegate_it' },
          { type: 'USER', userId: 'delegate_nl' },
          { type: 'SECTION', name: 'ESN Leiden', email: 'board@leiden.example' },
        ],
      });
      const question = await ask(nl, topic.id, 'Budget?');
      expect(emails().map((mail) => mail.to)).toEqual([
        'delegate.it@esn.it',
        'board@leiden.example',
      ]);
      expect(emails()[0]).toMatchObject({
        templateKey: 'notify-new-question',
        variables: { detail: 'Budget?', title: topic.name },
      });
      const link = `/topics/${topic.id}/standard?question=${question.body.id}`;
      expect(emails()[0]?.variables.url).toContain(link);

      emails().length = 0;
      const answer = await it_<AnswerDto>(
        'POST',
        `/topics/${topic.id}/questions/${question.body.id}/answers`,
        { text: 'Yes' },
      );
      expect(emails()).toMatchObject([
        { to: 'delegate.nl@esn.nl', templateKey: 'notify-new-answer' },
      ]);
      expect(emails()[0]?.variables.url).toContain(`${link}&answer=${answer.body.id}`);
    });

    it('locks a question once it is answered, for administrators too', async () => {
      const topic = await createStandardTopic(admin, context);
      const { body: question } = await ask(nl, topic.id);
      const path = `/topics/${topic.id}/questions/${question.id}`;
      const answer = await it_<AnswerDto>('POST', `${path}/answers`, { text: 'Yes' });
      for (const client of [nl, admin]) {
        expect((await client('PUT', path, { summary: 'Changed' })).status).toBe(409);
        expect((await client('DELETE', path)).status).toBe(409);
      }
      expect((await admin('DELETE', `${path}/answers/${answer.body.id}`)).status).toBe(204);
      expect((await nl('DELETE', path)).status).toBe(204);
    });

    it('accepts answers but no questions between closing and the answer deadline', async () => {
      const topic = await createStandardTopic(admin, context, { acceptAnswersUntil: inMinutes(5) });
      const { body: question } = await ask(nl, topic.id);
      await admin('POST', `/topics/${topic.id}/close`);
      expect((await ask(nl, topic.id)).status).toBe(403);
      const answers = `/topics/${topic.id}/questions/${question.id}/answers`;
      expect((await nl('POST', answers, { text: 'Not a subject' })).status).toBe(403);
      expect((await it_('POST', answers, { text: 'In time' })).status).toBe(201);
      await admin('PUT', `/topics/${topic.id}`, { acceptAnswersUntil: inMinutes(-1) });
      expect((await it_('POST', answers, { text: 'Too late' })).status).toBe(403);
    });

    it('limits asking to the chosen roles', async () => {
      const topic = await createStandardTopic(admin, context, {
        rolesAbleToInteract: ['NATIONAL_BOARD'],
      });
      expect((await ask(nl, topic.id)).status).toBe(403);
      expect((await ask(await apiAs(bundle, 'scrutineer'), topic.id)).status).toBe(201);
    });

    it('counts concurrent upvotes of one person once, and sorts on upvotes', async () => {
      const topic = await createStandardTopic(admin, context);
      const first = await ask(nl, topic.id, 'First');
      await ask(nl, topic.id, 'Second');
      const upvotes = `/topics/${topic.id}/questions/${first.body.id}/upvotes`;
      const results = await Promise.all(Array.from({ length: 5 }, () => it_('POST', upvotes)));
      expect(results.every((result) => result.status === 201)).toBe(true);
      const list = await nl<QuestionsListDto>('GET', `/topics/${topic.id}/questions?sort=upvotes`);
      expect(list.body.questions.map((q) => [q.summary, q.numOfUpvotes])).toEqual([
        ['First', 1],
        ['Second', 0],
      ]);
    });

    it('limits how fast one person can ask, without holding back others', async () => {
      const { id } = await createStandardTopic(admin, context);
      for (let n = 0; n < 30; n += 1) await expectOk(ask(nl, id));
      const tooMany = await ask(nl, id);
      expect(tooMany.status).toBe(429);
      expect(tooMany.body.error.code).toBe('TOO_MANY_MESSAGES');
      expect((await ask(admin, id)).status).toBe(201);
    });

    it('refuses to move content between a standard and a live topic', async () => {
      const standard = await createStandardTopic(admin, context);
      const live = await createLiveTopic(admin, context);
      expect((await ask(nl, live.id)).status).toBe(404);
      expect((await post(nl, standard.id, { type: 'APPRECIATION', text: 'Great' })).status).toBe(
        404,
      );
    });
  });

  describe('overview of all questions and answers', () => {
    const overview = async (client: ApiClient, query = '') =>
      (await expectOk(client<QaOverviewDto>('GET', `/topics/overview${query}`))).topics;

    it('puts the questions and answers of every topic on one page, oldest first', async () => {
      const a = await createStandardTopic(admin, context, { name: 'Treasurer' });
      const b = await createStandardTopic(admin, context, { name: 'Budget' });
      await createStandardTopic(admin, context, { name: 'Nobody asked' });
      const first = await expectOk(ask(nl, a.id, 'First'));
      await expectOk(ask(nl, a.id, 'Second'));
      await expectOk(ask(nl, b.id, 'How much?'));
      await expectOk(
        admin('POST', `/topics/${a.id}/questions/${first.id}/answers`, { text: 'Because' }),
      );

      const topics = await overview(nl);
      expect(topics.map((topic) => topic.name)).toEqual(['Budget', 'Treasurer']);
      const questions = topics[1]?.questions ?? [];
      expect(questions.map((question) => question.summary)).toEqual(['First', 'Second']);
      expect(questions.map((q) => q.answers.map((answer) => answer.text))).toEqual([
        ['Because'],
        [],
      ]);
    });

    it('leaves out drafts and live topics for everybody, and filters on event and archive', async () => {
      const shown = await createStandardTopic(admin, context, { name: 'Shown' });
      const draft = await createStandardTopic(admin, context, { name: 'Draft' });
      const old = await createStandardTopic(admin, context, { name: 'Old' });
      for (const { id } of [shown, draft, old]) await expectOk(ask(admin, id));
      await unpublish(draft.id);
      await expectOk(admin('POST', `/topics/${old.id}/archive`));
      const live = await createLiveTopic(admin, context);
      await expectOk(post(nl, live.id, { type: 'QUESTION', summary: 'Hidden', anonymous: true }));

      for (const client of [nl, admin]) {
        expect((await overview(client)).map((topic) => topic.name)).toEqual(['Shown']);
        const archived = await overview(client, '?archived=true');
        expect(archived.map((topic) => topic.name)).toEqual(['Old']);
      }
      expect(await overview(nl, `?eventId=${context.eventId}`)).toHaveLength(1);
      expect(await overview(nl, '?eventId=other')).toHaveLength(0);
    });
  });

  describe('live wall', () => {
    it('never tells anybody who wrote an anonymous message', async () => {
      const live = await createLiveTopic(admin, context);
      const payloads: unknown[] = [];
      const unsubscribe = bundle.deps.realtime.subscribe(realtimeChannels.topic(live.id), {
        send: async (_event, payload) => {
          payloads.push(payload);
        },
        close: () => undefined,
      });
      const { body: message } = await post(nl, live.id, {
        type: 'QUESTION',
        summary: 'Secret',
        anonymous: true,
      });
      await admin('POST', `/topics/${live.id}/messages/${message.id}/upvotes`);
      const asAdmin = await admin('GET', `/topics/${live.id}/messages`);
      unsubscribe();
      expect(payloads).toHaveLength(2);
      expect(JSON.stringify([payloads, asAdmin.body])).not.toMatch(/delegate_nl|Nora|Leiden/);
    });

    it('requires signed questions when the topic says so, but not signed appreciations', async () => {
      const live = await createLiveTopic(admin, context, { mustBeSigned: true });
      const question = { type: 'QUESTION', summary: 'Hi', anonymous: true };
      const appreciation = { type: 'APPRECIATION', text: 'Great work', anonymous: true };
      expect((await post(nl, live.id, question)).body.error.code).toBe('MUST_BE_SIGNED');
      expect((await post(nl, live.id, appreciation)).status).toBe(201);
      await admin('PUT', `/topics/${live.id}`, { appreciations: false });
      expect((await post(nl, live.id, appreciation)).body.error.code).toBe(
        'APPRECIATIONS_DISABLED',
      );
    });

    it('bans the author together with deleting the message, but never an administrator', async () => {
      const live = await createLiveTopic(admin, context);
      const path = `/topics/${live.id}/messages`;
      const bad = await post(nl, live.id, { type: 'QUESTION', summary: 'Rude', anonymous: true });
      expect((await admin('POST', `${path}/${bad.body.id}/delete-and-ban`)).status).toBe(200);
      const again = await post(nl, live.id, { type: 'QUESTION', summary: 'Still here' });
      expect(again.body.error.code).toBe('USER_BANNED');

      const own = await post(admin, live.id, { type: 'QUESTION', summary: 'Mine' });
      expect((await admin('POST', `${path}/${own.body.id}/delete-and-ban`)).status).toBe(409);
    });

    it('limits how fast one person can post', async () => {
      const live = await createLiveTopic(admin, context);
      const results = await Promise.all(
        Array.from({ length: 20 }, (_, i) =>
          post(nl, live.id, { type: 'QUESTION', summary: `Spam ${i}` }),
        ),
      );
      expect(results.filter((result) => result.status === 201)).toHaveLength(15);
      expect(results.filter((result) => result.status === 429)).toHaveLength(5);
      expect((await post(it_, live.id, { type: 'QUESTION', summary: 'Hello' })).status).toBe(201);
    });
  });
});
