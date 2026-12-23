import {
  AnswerInputSchema,
  AnswerSchema,
  CreateDraftSchema,
  CreateLiveMessageSchema,
  CreateTopicSchema,
  DismissReportsSchema,
  DraftSchema,
  DraftsResponseSchema,
  LiveMessageReportsResponseSchema,
  LiveMessageSchema,
  LiveMessagesResponseSchema,
  PaginationQuerySchema,
  QaOverviewSchema,
  QuestionInputSchema,
  QuestionSchema,
  QuestionSortSchema,
  QuestionsListResponseSchema,
  RelatedTopicsResponseSchema,
  ReportAnsweredSchema,
  SimilarQuestionsInputSchema,
  SimilarQuestionsResponseSchema,
  TopicFromApplicationSchema,
  TopicSchema,
  TopicSortSchema,
  TopicsListResponseSchema,
  TopicTypeSchema,
  UpdateDraftSchema,
  UpdateTopicSchema,
  UserSummariesResponseSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { xlsxResponse } from '../../core/http.js';
import { body, currentUser, errors, json, xlsx } from '../../core/openapi.js';
import {
  defineRoute,
  requireAuth,
  requireNotBanned,
  requirePermission,
} from '../../core/permissions/index.js';
import { buildXlsx } from '../../core/spreadsheet.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { DraftsService } from './drafts-service.js';
import { LiveMessagesService } from './live-service.js';
import { QuestionLookupService } from './lookup-service.js';
import { PromotionService } from './promotion-service.js';
import { QuestionsService } from './qa-service.js';
import { TopicsRepository } from './repository.js';
import { TopicsService } from './service.js';

const TAGS = ['Topics'];
const LIVE_TAGS = ['Live messages'];

const IdParam = z.object({ id: z.string().min(1) });
const RelatedParams = IdParam.extend({ otherId: z.string().min(1) });
const QuestionParams = IdParam.extend({ questionId: z.string().min(1) });
const AnswerParams = QuestionParams.extend({ answerId: z.string().min(1) });
const MessageParams = IdParam.extend({ messageId: z.string().min(1) });
const ReportParams = IdParam.extend({ reportId: z.string().min(1) });

const searchQuery = z.string().max(200).optional();
const TopicsQuerySchema = PaginationQuerySchema.extend({
  search: searchQuery,
  categoryId: z.string().optional(),
  eventId: z.string().optional(),
  type: TopicTypeSchema.optional(),
  archived: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  sort: TopicSortSchema.default('newest'),
});
const OverviewQuerySchema = TopicsQuerySchema.pick({ eventId: true, archived: true });
const QuestionsQuerySchema = PaginationQuerySchema.extend({
  search: searchQuery,
  sort: QuestionSortSchema.default('activity'),
});

const noContent = { 204: { description: 'Done' }, ...errors };

function createServices(deps: AppDeps) {
  const repo = new TopicsRepository(deps.prisma);
  const topics = new TopicsService(repo, deps);
  return {
    topics,
    questions: new QuestionsService(repo, topics, deps),
    lookup: new QuestionLookupService(repo, topics),
    live: new LiveMessagesService(repo, topics, deps),
    drafts: new DraftsService(repo, topics),
    promotion: new PromotionService(repo, topics, deps),
  };
}

export function createTopicsRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const { topics, questions, lookup, live, promotion } = createServices(deps);

  // --- Topics ----------------------------------------------------------------------------------

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags: TAGS,
      policy: requireAuth,
      module: 'topics',
      request: { query: TopicsQuerySchema },
      responses: { 200: json('Topics the user can see', TopicsListResponseSchema), ...errors },
    }),
    async (c) => {
      const { sort, page, pageSize, ...filter } = c.req.valid('query');
      return c.json(await topics.list(currentUser(c), filter, sort, { page, pageSize }), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags: TAGS,
      policy: requirePermission('topics.manage'),
      module: 'topics',
      request: { body: body(CreateTopicSchema) },
      responses: { 201: json('Created', TopicSchema), ...errors },
    }),
    async (c) => c.json(await topics.create(c.req.valid('json'), currentUser(c)), 201),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/from-application',
      tags: TAGS,
      policy: requirePermission('topics.manage'),
      module: 'topics',
      request: { body: body(TopicFromApplicationSchema) },
      responses: { 201: json('The new draft topic', TopicSchema), ...errors },
    }),
    async (c) => c.json(await promotion.promote(c.req.valid('json'), currentUser(c)), 201),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/overview',
      tags: TAGS,
      policy: requireAuth,
      module: 'topics',
      request: { query: OverviewQuerySchema },
      responses: {
        200: json('All written questions and answers of published topics', QaOverviewSchema),
        ...errors,
      },
    }),
    async (c) => c.json(await lookup.overview(c.req.valid('query')), 200),
  );

  // POST, so that a question nobody has posted yet does not end up in the logs of a web server.
  router.openapi(
    defineRoute({
      method: 'post',
      path: '/similar-questions',
      tags: TAGS,
      policy: requireAuth,
      module: 'topics',
      request: { body: body(SimilarQuestionsInputSchema) },
      responses: {
        200: json(
          'Written questions like this one, answered first',
          SimilarQuestionsResponseSchema,
        ),
        ...errors,
      },
    }),
    async (c) =>
      c.json({ questions: await lookup.similar(c.req.valid('json'), currentUser(c)) }, 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}',
      tags: TAGS,
      policy: requireAuth,
      module: 'topics',
      request: { params: IdParam },
      responses: { 200: json('Topic', TopicSchema), ...errors },
    }),
    async (c) => c.json(await topics.view(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}',
      tags: TAGS,
      policy: requirePermission('topics.manage'),
      module: 'topics',
      request: { params: IdParam, body: body(UpdateTopicSchema) },
      responses: { 200: json('Updated', TopicSchema), ...errors },
    }),
    async (c) =>
      c.json(
        await topics.update(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags: TAGS,
      policy: requirePermission('topics.manage'),
      module: 'topics',
      request: { params: IdParam },
      responses: noContent,
    }),
    async (c) => {
      await topics.delete(c.req.valid('param').id, currentUser(c));
      return c.body(null, 204);
    },
  );

  for (const action of ['open', 'close', 'archive', 'unarchive'] as const) {
    router.openapi(
      defineRoute({
        method: 'post',
        path: `/{id}/${action}`,
        tags: TAGS,
        policy: requirePermission('topics.manage'),
        module: 'topics',
        request: { params: IdParam },
        responses: { 200: json('Updated', TopicSchema), ...errors },
      }),
      async (c) => c.json(await topics[action](c.req.valid('param').id, currentUser(c)), 200),
    );
  }

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/duplicate',
      tags: TAGS,
      policy: requirePermission('topics.manage'),
      module: 'topics',
      request: { params: IdParam },
      responses: { 201: json('The new draft', TopicSchema), ...errors },
    }),
    async (c) => c.json(await topics.duplicate(c.req.valid('param').id, currentUser(c)), 201),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/export',
      tags: TAGS,
      policy: requirePermission('topics.manage'),
      module: 'topics',
      request: { params: IdParam },
      responses: xlsx,
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      const user = currentUser(c);
      const topic = await topics.get(id, user);
      const service = topic.type === 'LIVE' ? live : questions;
      return xlsxResponse(
        await buildXlsx(await service.exportSheets(id, user)),
        `${topic.name}.xlsx`,
      );
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/related',
      tags: TAGS,
      policy: requireAuth,
      module: 'topics',
      request: { params: IdParam },
      responses: { 200: json('Related topics', RelatedTopicsResponseSchema), ...errors },
    }),
    async (c) =>
      c.json({ related: await topics.listRelated(c.req.valid('param').id, currentUser(c)) }, 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/related/{otherId}',
      tags: TAGS,
      policy: requirePermission('topics.manage'),
      module: 'topics',
      request: { params: RelatedParams },
      responses: { 201: json('Linked', RelatedTopicsResponseSchema), ...errors },
    }),
    async (c) => {
      const { id, otherId } = c.req.valid('param');
      await topics.link(id, otherId, currentUser(c));
      return c.json({ related: await topics.listRelated(id, currentUser(c)) }, 201);
    },
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}/related/{otherId}',
      tags: TAGS,
      policy: requirePermission('topics.manage'),
      module: 'topics',
      request: { params: RelatedParams },
      responses: noContent,
    }),
    async (c) => {
      const { id, otherId } = c.req.valid('param');
      await topics.unlink(id, otherId, currentUser(c));
      return c.body(null, 204);
    },
  );

  // --- Questions -------------------------------------------------------------------------------

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/questions',
      tags: TAGS,
      policy: requireAuth,
      module: 'topics',
      request: { params: IdParam, query: QuestionsQuerySchema },
      responses: { 200: json('Questions with answers', QuestionsListResponseSchema), ...errors },
    }),
    async (c) => {
      const { search, sort, page, pageSize } = c.req.valid('query');
      const list = await questions.list(c.req.valid('param').id, currentUser(c), {
        ...(search ? { search } : {}),
        sort,
        page: { page, pageSize },
      });
      return c.json(list, 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/questions',
      tags: TAGS,
      policy: requireNotBanned,
      module: 'topics',
      request: { params: IdParam, body: body(QuestionInputSchema) },
      responses: { 201: json('Created', QuestionSchema), ...errors },
    }),
    async (c) =>
      c.json(
        await questions.create(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        201,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/questions/{questionId}',
      tags: TAGS,
      policy: requireAuth,
      module: 'topics',
      request: { params: QuestionParams },
      responses: { 200: json('Question', QuestionSchema), ...errors },
    }),
    async (c) => {
      const { id, questionId } = c.req.valid('param');
      return c.json(await questions.get(id, questionId, currentUser(c)), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}/questions/{questionId}',
      tags: TAGS,
      policy: requireNotBanned,
      module: 'topics',
      request: { params: QuestionParams, body: body(QuestionInputSchema) },
      responses: { 200: json('Updated', QuestionSchema), ...errors },
    }),
    async (c) => {
      const { id, questionId } = c.req.valid('param');
      return c.json(
        await questions.update(id, questionId, c.req.valid('json'), currentUser(c)),
        200,
      );
    },
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}/questions/{questionId}',
      tags: TAGS,
      policy: requireNotBanned,
      module: 'topics',
      request: { params: QuestionParams },
      responses: noContent,
    }),
    async (c) => {
      const { id, questionId } = c.req.valid('param');
      await questions.delete(id, questionId, currentUser(c));
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/questions/{questionId}/upvotes',
      tags: TAGS,
      policy: requireAuth,
      module: 'topics',
      request: { params: QuestionParams },
      responses: { 200: json('Who upvoted', UserSummariesResponseSchema), ...errors },
    }),
    async (c) => {
      const { id, questionId } = c.req.valid('param');
      return c.json({ users: await questions.upvoters(id, questionId, currentUser(c)) }, 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/questions/{questionId}/upvotes',
      tags: TAGS,
      policy: requireNotBanned,
      module: 'topics',
      request: { params: QuestionParams },
      responses: { 201: json('Upvoted', QuestionSchema), ...errors },
    }),
    async (c) => {
      const { id, questionId } = c.req.valid('param');
      await questions.setUpvote(id, questionId, true, currentUser(c));
      return c.json(await questions.get(id, questionId, currentUser(c)), 201);
    },
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}/questions/{questionId}/upvotes',
      tags: TAGS,
      policy: requireNotBanned,
      module: 'topics',
      request: { params: QuestionParams },
      responses: noContent,
    }),
    async (c) => {
      const { id, questionId } = c.req.valid('param');
      await questions.setUpvote(id, questionId, false, currentUser(c));
      return c.body(null, 204);
    },
  );

  // --- Answers ---------------------------------------------------------------------------------

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/questions/{questionId}/answers',
      tags: TAGS,
      policy: requireNotBanned,
      module: 'topics',
      request: { params: QuestionParams, body: body(AnswerInputSchema) },
      responses: { 201: json('Created', AnswerSchema), ...errors },
    }),
    async (c) => {
      const { id, questionId } = c.req.valid('param');
      const { text } = c.req.valid('json');
      return c.json(await questions.createAnswer(id, questionId, text, currentUser(c)), 201);
    },
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}/questions/{questionId}/answers/{answerId}',
      tags: TAGS,
      policy: requireNotBanned,
      module: 'topics',
      request: { params: AnswerParams, body: body(AnswerInputSchema) },
      responses: { 200: json('Updated', AnswerSchema), ...errors },
    }),
    async (c) => {
      const { id, questionId, answerId } = c.req.valid('param');
      const { text } = c.req.valid('json');
      return c.json(
        await questions.updateAnswer(id, questionId, answerId, text, currentUser(c)),
        200,
      );
    },
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}/questions/{questionId}/answers/{answerId}',
      tags: TAGS,
      policy: requireNotBanned,
      module: 'topics',
      request: { params: AnswerParams },
      responses: noContent,
    }),
    async (c) => {
      const { id, questionId, answerId } = c.req.valid('param');
      await questions.deleteAnswer(id, questionId, answerId, currentUser(c));
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/questions/{questionId}/answers/{answerId}/claps',
      tags: TAGS,
      policy: requireAuth,
      module: 'topics',
      request: { params: AnswerParams },
      responses: { 200: json('Who clapped', UserSummariesResponseSchema), ...errors },
    }),
    async (c) => {
      const { id, questionId, answerId } = c.req.valid('param');
      return c.json(
        { users: await questions.clappers(id, questionId, answerId, currentUser(c)) },
        200,
      );
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/questions/{questionId}/answers/{answerId}/claps',
      tags: TAGS,
      policy: requireNotBanned,
      module: 'topics',
      request: { params: AnswerParams },
      responses: { 201: json('Clapped', QuestionSchema), ...errors },
    }),
    async (c) => {
      const { id, questionId, answerId } = c.req.valid('param');
      await questions.setClap(id, questionId, answerId, true, currentUser(c));
      return c.json(await questions.get(id, questionId, currentUser(c)), 201);
    },
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}/questions/{questionId}/answers/{answerId}/claps',
      tags: TAGS,
      policy: requireNotBanned,
      module: 'topics',
      request: { params: AnswerParams },
      responses: noContent,
    }),
    async (c) => {
      const { id, questionId, answerId } = c.req.valid('param');
      await questions.setClap(id, questionId, answerId, false, currentUser(c));
      return c.body(null, 204);
    },
  );

  // --- Live messages ---------------------------------------------------------------------------

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/messages',
      tags: LIVE_TAGS,
      policy: requireAuth,
      module: 'live',
      request: { params: IdParam },
      responses: { 200: json('Messages, newest first', LiveMessagesResponseSchema), ...errors },
    }),
    async (c) =>
      c.json({ messages: await live.list(c.req.valid('param').id, currentUser(c)) }, 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/messages',
      tags: LIVE_TAGS,
      policy: requireNotBanned,
      module: 'live',
      request: { params: IdParam, body: body(CreateLiveMessageSchema) },
      responses: { 201: json('Posted', LiveMessageSchema), ...errors },
    }),
    async (c) =>
      c.json(await live.create(c.req.valid('param').id, c.req.valid('json'), currentUser(c)), 201),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}/messages/{messageId}',
      tags: LIVE_TAGS,
      policy: requireNotBanned,
      module: 'live',
      request: { params: MessageParams },
      responses: noContent,
    }),
    async (c) => {
      const { id, messageId } = c.req.valid('param');
      await live.delete(id, messageId, currentUser(c));
      return c.body(null, 204);
    },
  );

  for (const [path, policy, completed] of [
    ['mark-complete', requireNotBanned, true],
    ['undo-complete', requirePermission('topics.moderate'), false],
  ] as const) {
    router.openapi(
      defineRoute({
        method: 'post',
        path: `/{id}/messages/{messageId}/${path}`,
        tags: LIVE_TAGS,
        policy,
        module: 'live',
        request: { params: MessageParams },
        responses: { 200: json('Updated', LiveMessageSchema), ...errors },
      }),
      async (c) => {
        const { id, messageId } = c.req.valid('param');
        return c.json(await live.setCompleted(id, messageId, completed, currentUser(c)), 200);
      },
    );
  }

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/messages/{messageId}/delete-and-ban',
      tags: LIVE_TAGS,
      policy: requirePermission('topics.moderate'),
      module: 'live',
      request: { params: MessageParams },
      responses: {
        200: json('Message deleted and its author banned', z.object({ ok: z.literal(true) })),
        ...errors,
      },
    }),
    async (c) => {
      const { id, messageId } = c.req.valid('param');
      await live.deleteAndBan(id, messageId, currentUser(c));
      return c.json({ ok: true as const }, 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/messages/{messageId}/upvotes',
      tags: LIVE_TAGS,
      policy: requireAuth,
      module: 'live',
      request: { params: MessageParams },
      responses: { 200: json('Who upvoted', UserSummariesResponseSchema), ...errors },
    }),
    async (c) => {
      const { id, messageId } = c.req.valid('param');
      return c.json({ users: await live.upvoters(id, messageId, currentUser(c)) }, 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/messages/{messageId}/upvotes',
      tags: LIVE_TAGS,
      policy: requireNotBanned,
      module: 'live',
      request: { params: MessageParams },
      responses: { 201: json('Upvoted', LiveMessageSchema), ...errors },
    }),
    async (c) => {
      const { id, messageId } = c.req.valid('param');
      return c.json(await live.setUpvote(id, messageId, true, currentUser(c)), 201);
    },
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}/messages/{messageId}/upvotes',
      tags: LIVE_TAGS,
      policy: requireNotBanned,
      module: 'live',
      request: { params: MessageParams },
      responses: noContent,
    }),
    async (c) => {
      const { id, messageId } = c.req.valid('param');
      await live.setUpvote(id, messageId, false, currentUser(c));
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/messages/{messageId}/reports',
      tags: LIVE_TAGS,
      policy: requireNotBanned,
      module: 'live',
      request: { params: MessageParams, body: body(ReportAnsweredSchema) },
      responses: {
        201: json('Reported to the moderators as already answered', LiveMessageSchema),
        ...errors,
      },
    }),
    async (c) => {
      const { id, messageId } = c.req.valid('param');
      return c.json(await live.report(id, messageId, c.req.valid('json'), currentUser(c)), 201);
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/reports',
      tags: LIVE_TAGS,
      policy: requirePermission('topics.moderate'),
      module: 'live',
      request: { params: IdParam },
      responses: {
        200: json('Open reports, oldest first', LiveMessageReportsResponseSchema),
        ...errors,
      },
    }),
    async (c) =>
      c.json({ reports: await live.openReports(c.req.valid('param').id, currentUser(c)) }, 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/reports/dismiss',
      tags: LIVE_TAGS,
      policy: requirePermission('topics.moderate'),
      module: 'live',
      request: { params: IdParam, body: body(DismissReportsSchema) },
      responses: noContent,
    }),
    async (c) => {
      const { reportIds } = c.req.valid('json');
      await live.dismissReports(c.req.valid('param').id, reportIds, currentUser(c));
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/reports/{reportId}/confirm',
      tags: LIVE_TAGS,
      policy: requirePermission('topics.moderate'),
      module: 'live',
      request: { params: ReportParams },
      responses: { 200: json('Question completed', LiveMessageSchema), ...errors },
    }),
    async (c) => {
      const { id, reportId } = c.req.valid('param');
      return c.json(await live.confirmReport(id, reportId, currentUser(c)), 200);
    },
  );

  return router;
}

export function createDraftsRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const { drafts } = createServices(deps);
  const tags = ['Drafts'];

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requireAuth,
      module: 'topics',
      request: { query: z.object({ topicId: z.string().optional() }) },
      responses: { 200: json('Own drafts, newest first', DraftsResponseSchema), ...errors },
    }),
    async (c) => {
      const { topicId } = c.req.valid('query');
      return c.json({ drafts: await drafts.list(topicId ?? null, currentUser(c)) }, 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags,
      policy: requireNotBanned,
      module: 'topics',
      request: { body: body(CreateDraftSchema) },
      responses: { 201: json('Saved', DraftSchema), ...errors },
    }),
    async (c) => c.json(await drafts.create(c.req.valid('json'), currentUser(c)), 201),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}',
      tags,
      policy: requireAuth,
      module: 'topics',
      request: { params: IdParam },
      responses: { 200: json('Draft', DraftSchema), ...errors },
    }),
    async (c) => c.json(await drafts.get(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}',
      tags,
      policy: requireNotBanned,
      module: 'topics',
      request: { params: IdParam, body: body(UpdateDraftSchema) },
      responses: { 200: json('Saved', DraftSchema), ...errors },
    }),
    async (c) =>
      c.json(
        await drafts.update(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags,
      policy: requireAuth,
      module: 'topics',
      request: { params: IdParam },
      responses: noContent,
    }),
    async (c) => {
      await drafts.delete(c.req.valid('param').id, currentUser(c));
      return c.body(null, 204);
    },
  );

  return router;
}
