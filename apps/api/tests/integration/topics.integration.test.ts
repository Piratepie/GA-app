import type {
  AnswerDto,
  LiveMessageDto,
  LiveMessageReportDto,
  QaOverviewDto,
  QuestionDto,
  QuestionsListDto,
  SimilarQuestionDto,
  TopicDto,
  TopicsListDto,
} from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { InMemoryJobQueue } from '../../src/core/jobs/queue.js';
import { realtimeChannels } from '../../src/core/realtime/hub.js';
import { forgetAnonymousAuthors, sweepTopics } from '../../src/features/topics/jobs.js';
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

  describe('planned opening', () => {
    /** As if the chosen moment has come, before the job had a chance to run. */
    const letTimePass = (id: string) =>
      bundle.prismaHandle.prisma.topic.update({
        where: { id },
        data: { willOpenAt: new Date(Date.now() - 1000) },
      });
    const get = async (client: ApiClient, id: string) =>
      expectOk(client<TopicDto>('GET', `/topics/${id}`));

    it('shows the topic but refuses questions until the server clock says it is open', async () => {
      const willOpenAt = inMinutes(30);
      const topic = await createStandardTopic(admin, context, { willOpenAt });
      expect(await get(nl, topic.id)).toMatchObject({ isClosed: true, canPost: false, willOpenAt });
      expect((await ask(nl, topic.id)).status).toBe(403);

      await letTimePass(topic.id);
      expect(await get(nl, topic.id)).toMatchObject({
        isClosed: false,
        canPost: true,
        willOpenAt: null,
      });
      expect((await ask(nl, topic.id)).status).toBe(201);
    });

    it('opens a live topic by itself and tells its followers once, also after a long pause', async () => {
      const topic = await createStandardTopic(admin, context, {
        type: 'LIVE',
        subjects: [],
        willOpenAt: inMinutes(30),
      });
      await expectOk(nl('PUT', `/notifications/follows/topic/${topic.id}`));
      const count = () =>
        bundle.prismaHandle.prisma.notification.count({ where: { event: 'topic.opened' } });

      await sweepTopics(bundle.deps);
      expect(await count()).toBe(0);
      const muchLater = new Date(Date.now() + 24 * 60 * 60_000);
      await sweepTopics(bundle.deps, muchLater);
      await sweepTopics(bundle.deps, muchLater);
      expect(await count()).toBe(1);
      expect(await get(nl, topic.id)).toMatchObject({ isClosed: false, canPost: true });
    });

    it('closes a topic that should have opened and closed while the server was down', async () => {
      const topic = await createStandardTopic(admin, context, {
        willOpenAt: inMinutes(10),
        willCloseAt: inMinutes(20),
      });
      await expectOk(nl('PUT', `/notifications/follows/topic/${topic.id}`));
      await sweepTopics(bundle.deps, new Date(Date.now() + 60 * 60_000));
      expect(await get(nl, topic.id)).toMatchObject({ isClosed: true, willOpenAt: null });
      expect(await bundle.prismaHandle.prisma.notification.count()).toBe(0);
    });

    it('forgets the plan when somebody opens, closes or archives the topic by hand', async () => {
      for (const [action, isClosed] of [
        ['open', false],
        ['close', true],
        ['archive', true],
      ] as const) {
        const topic = await createStandardTopic(admin, context, { willOpenAt: inMinutes(30) });
        await expectOk(admin('POST', `/topics/${topic.id}/${action}`));
        await sweepTopics(bundle.deps, new Date(Date.now() + 60 * 60_000));
        expect(await get(admin, topic.id)).toMatchObject({ isClosed, willOpenAt: null });
      }
    });

    it('leaves a live topic to the chair again when the plan is taken away', async () => {
      const live = await createStandardTopic(admin, context, {
        type: 'LIVE',
        subjects: [],
        willOpenAt: inMinutes(30),
      });
      const standard = await createStandardTopic(admin, context, { willOpenAt: inMinutes(30) });
      const cancel = (id: string) =>
        expectOk(admin<TopicDto>('PUT', `/topics/${id}`, { willOpenAt: null }));
      expect((await cancel(live.id)).isClosed).toBe(true);
      expect((await cancel(standard.id)).isClosed).toBe(false);
    });

    it('does not reopen a topic from a form that was open while the moment passed', async () => {
      const topic = await createStandardTopic(admin, context);
      await expectOk(admin('POST', `/topics/${topic.id}/close`));
      const saved = await expectOk(
        admin<TopicDto>('PUT', `/topics/${topic.id}`, { willOpenAt: inMinutes(-1) }),
      );
      expect(saved.isClosed).toBe(true);
    });

    it('announces an opening once when somebody saves or opens the topic before the job runs', async () => {
      for (const act of [
        (id: string) => admin('PUT', `/topics/${id}`, { willOpenAt: null }),
        (id: string) => admin('POST', `/topics/${id}/open`),
      ]) {
        const topic = await createStandardTopic(admin, context, { willOpenAt: inMinutes(30) });
        await expectOk(nl('PUT', `/notifications/follows/topic/${topic.id}`));
        await letTimePass(topic.id);
        await expectOk(act(topic.id));
        await sweepTopics(bundle.deps);
        const announced = await bundle.prismaHandle.prisma.notification.count({
          where: { event: 'topic.opened', targetId: topic.id },
        });
        expect(announced).toBe(1);
      }
    });

    it('waits with the announcement while topics are switched off', async () => {
      const topic = await createStandardTopic(admin, context, { willOpenAt: inMinutes(30) });
      await expectOk(nl('PUT', `/notifications/follows/topic/${topic.id}`));
      await letTimePass(topic.id);
      const switchTopics = (hideQATopics: boolean) =>
        bundle.prismaHandle.prisma.appConfiguration.update({
          where: { id: 1 },
          data: { hideQATopics },
        });
      await switchTopics(true);
      await sweepTopics(bundle.deps);
      expect(await bundle.prismaHandle.prisma.notification.count()).toBe(0);
      await switchTopics(false);
      await sweepTopics(bundle.deps);
      expect(await bundle.prismaHandle.prisma.notification.count()).toBe(1);
    });

    it('says so when a live topic cannot open by itself, because the moment has passed', async () => {
      const live = await createStandardTopic(admin, context, { type: 'LIVE', subjects: [] });
      const saved = await admin<ErrorBody>('PUT', `/topics/${live.id}`, {
        willOpenAt: inMinutes(-5),
      });
      expect(saved.body.error.code).toBe('OPENING_IN_PAST');
    });

    it('refuses to close before it opens', async () => {
      const topic = await createStandardTopic(admin, context, { willOpenAt: inMinutes(30) });
      const saved = await admin<ErrorBody>('PUT', `/topics/${topic.id}`, {
        willCloseAt: inMinutes(20),
      });
      expect(saved.status).toBe(400);
      expect(saved.body.error.code).toBe('OPENS_AFTER_CLOSING');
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

  describe('similar questions', () => {
    const similar = async (client: ApiClient, topicId: string, text: string) =>
      (
        await expectOk(
          client<{ questions: SimilarQuestionDto[] }>('POST', '/topics/similar-questions', {
            topicId,
            text,
          }),
        )
      ).questions;
    const answer = (topicId: string, questionId: string, text: string) =>
      expectOk(admin('POST', `/topics/${topicId}/questions/${questionId}/answers`, { text }));

    it('finds an answered question from the preparatory and the live Q&A, in other words', async () => {
      const topic = await createStandardTopic(admin, context, { name: 'Budget' });
      const live = await createLiveTopic(admin, context);
      const asked = await expectOk(ask(nl, topic.id, 'Why are the membership fees increasing?'));
      await expectOk(ask(nl, topic.id, 'Who organises the next event?'));
      await answer(topic.id, asked.id, `Costs went up. ${'x'.repeat(300)}`);

      for (const from of [topic, live]) {
        const [found, ...others] = await similar(
          it_,
          from.id,
          "What's the membership fee increase?",
        );
        expect(others).toEqual([]);
        expect(found).toMatchObject({ id: asked.id, topic: { id: topic.id, name: 'Budget' } });
        expect(found?.answer).toMatch(/^Costs went up\. x+…$/);
      }
    });

    it('needs more than one shared word, and ignores common words and punctuation', async () => {
      const topic = await createStandardTopic(admin, context);
      await expectOk(ask(nl, topic.id, 'What is your plan for the budget?'));
      expect(await similar(nl, topic.id, 'What is your')).toEqual([]);
      expect(await similar(nl, topic.id, 'Budget for travelling to sections')).toEqual([]);
      expect(await similar(nl, topic.id, "?!':&|()\\")).toEqual([]);
      expect(await similar(nl, topic.id, 'budget')).toHaveLength(1);
      expect(await similar(nl, topic.id, "budget & plan | 'or' <->")).toHaveLength(1);
    });

    it('shows answered questions first, then the own topic', async () => {
      const own = await createStandardTopic(admin, context, { name: 'Own' });
      const other = await createStandardTopic(admin, context, { name: 'Other' });
      const third = await createStandardTopic(admin, context, { name: 'Third' });
      const answered = await expectOk(ask(nl, other.id, 'Travel budget'));
      await answer(other.id, answered.id, 'Yes');
      await expectOk(ask(nl, own.id, 'Travel budget'));
      await expectOk(ask(nl, third.id, 'Travel budget'));

      const found = await similar(nl, own.id, 'travel budget');
      expect(found.map((question) => question.topic.name)).toEqual(['Other', 'Own', 'Third']);
      expect(found.map((question) => question.answer)).toEqual(['Yes', null, null]);
    });

    it('never shows drafts or live messages, and keeps archived answers', async () => {
      const topic = await createStandardTopic(admin, context);
      const draft = await createStandardTopic(admin, context);
      const old = await createStandardTopic(admin, context, { name: 'Old' });
      const live = await createLiveTopic(admin, context);
      await expectOk(ask(admin, draft.id, 'Secret budget'));
      await unpublish(draft.id);
      await expectOk(ask(nl, old.id, 'Secret budget'));
      await expectOk(admin('POST', `/topics/${old.id}/archive`));
      await expectOk(
        post(nl, live.id, { type: 'QUESTION', summary: 'Secret budget', anonymous: true }),
      );
      for (const client of [nl, admin]) {
        const found = await similar(client, topic.id, 'secret budget');
        expect(found.map((question) => question.topic.name)).toEqual(['Old']);
      }
      const hidden = { topicId: draft.id, text: 'secret budget' };
      expect((await nl('POST', '/topics/similar-questions', hidden)).status).toBe(404);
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

    it('forgets who wrote an anonymous message 30 days after the topic closed', async () => {
      const { prisma } = bundle.prismaHandle;
      const [closed, open] = [
        await createLiveTopic(admin, context),
        await createLiveTopic(admin, context),
      ];
      const ask = (topicId: string, summary: string, anonymous = true) =>
        expectOk(post(nl, topicId, { type: 'QUESTION', summary, anonymous }));
      const secret = await ask(closed.id, 'Secret');
      await ask(closed.id, 'Signed', false);
      await ask(open.id, 'Still open');
      await expectOk(admin('POST', `/topics/${closed.id}/close`));
      const authors = async () => {
        const rows = await prisma.liveMessage.findMany();
        return Object.fromEntries(rows.map((row) => [row.summary, row.authorUserId]));
      };
      const run = (days: number) =>
        forgetAnonymousAuthors(bundle.deps, new Date(Date.now() + days * 24 * 60 * 60_000));
      const known = { Secret: 'delegate_nl', Signed: 'delegate_nl', 'Still open': 'delegate_nl' };

      await run(29);
      expect(await authors()).toEqual(known);
      await run(31);
      expect(await authors()).toEqual({ ...known, Secret: '#former-member' });

      const path = `/topics/${closed.id}/messages/${secret.id}`;
      const ban = await admin<ErrorBody>('POST', `${path}/delete-and-ban`);
      expect([ban.status, ban.body.error.code]).toEqual([409, 'AUTHOR_UNKNOWN']);
      expect((await admin('DELETE', path)).status).toBeLessThan(300);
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

  describe('reports that a live question was already answered', () => {
    const report = (client: ApiClient, message: LiveMessageDto, body: object) =>
      client<LiveMessageDto & ErrorBody>(
        'POST',
        `/topics/${message.topicId}/messages/${message.id}/reports`,
        body,
      );
    const openReports = async (topicId: string) =>
      (
        await expectOk(
          admin<{ reports: LiveMessageReportDto[] }>('GET', `/topics/${topicId}/reports`),
        )
      ).reports;
    const messageIn = async (client: ApiClient, topicId: string) => {
      const { messages } = await expectOk(
        client<{ messages: LiveMessageDto[] }>('GET', `/topics/${topicId}/messages`),
      );
      return messages[0];
    };
    const setup = async () => {
      const [topic, live] = await Promise.all([
        createStandardTopic(admin, context, { name: 'Budget' }),
        createLiveTopic(admin, context),
      ]);
      const written = await expectOk(ask(nl, topic.id, 'Why a higher fee?'));
      const question = { type: 'QUESTION', summary: 'Why pay more?', anonymous: true };
      return { topic, live, written, message: await expectOk(post(nl, live.id, question)) };
    };

    it('tells only the moderators, and leaves the question open until they confirm', async () => {
      const { topic, live, written, message } = await setup();
      const events: unknown[] = [];
      const unsubscribe = bundle.deps.realtime.subscribe(realtimeChannels.topic(live.id), {
        send: async (event, payload) => {
          events.push([event, payload]);
        },
        close: () => undefined,
      });

      const own = await expectOk(report(it_, message, { questionId: written.id }));
      expect(own).toMatchObject({ hasReported: true, completedAt: null });
      expect(events).toEqual([]);
      expect(await messageIn(nl, live.id)).toMatchObject({ hasReported: false, completedAt: null });

      const [open, ...others] = await openReports(live.id);
      expect(others).toEqual([]);
      expect(open).toMatchObject({
        messageId: message.id,
        reporter: { id: 'delegate_it' },
        question: { id: written.id, topic: { id: topic.id, name: 'Budget' } },
      });

      await expectOk(admin('POST', `/topics/${live.id}/reports/${open?.id}/confirm`));
      unsubscribe();
      expect(events).toMatchObject([
        ['message.updated', { message: { answeredIn: { id: written.id } } }],
      ]);
      expect(JSON.stringify(events)).not.toMatch(/delegate_|hasReported/);
      expect(await messageIn(nl, live.id)).toMatchObject({
        completedAt: expect.any(String),
        answeredIn: { id: written.id, summary: 'Why a higher fee?' },
      });
      expect(await openReports(live.id)).toEqual([]);
    });

    it('brings the report back when the moderators undo it', async () => {
      const { live, written, message } = await setup();
      await expectOk(report(it_, message, { questionId: written.id }));
      const [open] = await openReports(live.id);
      await expectOk(admin('POST', `/topics/${live.id}/reports/${open?.id}/confirm`));
      const undone = await expectOk(
        admin<LiveMessageDto>('POST', `/topics/${live.id}/messages/${message.id}/undo-complete`),
      );
      expect(undone).toMatchObject({ completedAt: null, answeredIn: null });
      expect(await openReports(live.id)).toHaveLength(1);
    });

    it('dismisses only the reports the moderator saw', async () => {
      const { live, message } = await setup();
      await expectOk(report(it_, message, { note: 'In the budget session' }));
      const [seen] = await openReports(live.id);
      await expectOk(report(admin, message, { note: 'On Friday' }));
      const dismiss = await admin('POST', `/topics/${live.id}/reports/dismiss`, {
        reportIds: [seen?.id],
      });
      expect(dismiss.status).toBe(204);
      expect((await openReports(live.id)).map((item) => item.note)).toEqual(['On Friday']);
      expect(await messageIn(nl, live.id)).toMatchObject({ completedAt: null });
    });

    it('refuses empty, repeated and late reports, and appreciations', async () => {
      const { live, message } = await setup();
      const code = async (body: object, on = message) =>
        (await report(it_, on, body)).body.error?.code;
      const note = { note: 'Before' };
      expect(await code({ note: '  ' })).toBe('VALIDATION_ERROR');
      expect(await code({ questionId: 'nothing' })).toBe('QUESTION_NOT_FOUND');
      expect(await code(note)).toBeUndefined();
      expect(await code(note)).toBe('ALREADY_REPORTED');
      await admin('POST', `/topics/${live.id}/messages/${message.id}/mark-complete`);
      expect(await code(note)).toBe('MESSAGE_COMPLETED');
      const thanks = await expectOk(post(nl, live.id, { type: 'APPRECIATION', text: 'Thanks' }));
      expect(await code(note, thanks)).toBe('NOT_A_QUESTION');
    });

    it('never shows a question from a draft', async () => {
      const { topic, live, written, message } = await setup();
      await expectOk(report(it_, message, { questionId: written.id }));
      const [open] = await openReports(live.id);
      await expectOk(admin('POST', `/topics/${live.id}/reports/${open?.id}/confirm`));
      await unpublish(topic.id);
      expect(await messageIn(it_, live.id)).toMatchObject({ answeredIn: null });
      const other = await expectOk(post(nl, live.id, { type: 'QUESTION', summary: 'Again?' }));
      const refused = await report(it_, other, { questionId: written.id });
      expect(refused.body.error.code).toBe('QUESTION_NOT_FOUND');
    });
  });
});
