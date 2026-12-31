import {
  CreateDraftSchema,
  CreateTopicSchema,
  DraftSchema,
  DraftsResponseSchema,
  EditPostSchema,
  MarkDuplicateSchema,
  PaginationQuerySchema,
  PostInputSchema,
  PostSchema,
  PostsListSchema,
  QaOverviewSchema,
  RelatedTopicsResponseSchema,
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
import { QuestionLookupService } from './lookup-service.js';
import { PostsService } from './posts-service.js';
import { PromotionService } from './promotion-service.js';
import { TopicsRepository } from './repository.js';
import { TopicsService } from './service.js';

const TAGS = ['Topics'];

const IdParam = z.object({ id: z.string().min(1) });
const RelatedParams = IdParam.extend({ otherId: z.string().min(1) });
const PostParams = IdParam.extend({ postId: z.string().min(1) });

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

const noContent = { 204: { description: 'Done' }, ...errors };

function createServices(deps: AppDeps) {
  const repo = new TopicsRepository(deps.prisma);
  const topics = new TopicsService(repo, deps);
  return {
    topics,
    posts: new PostsService(repo, topics, deps),
    lookup: new QuestionLookupService(repo, topics),
    drafts: new DraftsService(repo, topics),
    promotion: new PromotionService(repo, topics, deps),
  };
}

export function createTopicsRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const { topics, posts, lookup, promotion } = createServices(deps);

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
        200: json('All questions and answers of published topics', QaOverviewSchema),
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
      return xlsxResponse(
        await buildXlsx(await posts.exportSheets(id, user)),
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

  // --- Posts -----------------------------------------------------------------------------------

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/posts',
      tags: TAGS,
      policy: requireAuth,
      module: 'topics',
      request: { params: IdParam, query: z.object({ search: searchQuery }) },
      responses: {
        200: json('Questions with answers, and appreciations, newest first', PostsListSchema),
        ...errors,
      },
    }),
    async (c) => {
      const { search } = c.req.valid('query');
      return c.json(
        { posts: await posts.list(c.req.valid('param').id, currentUser(c), search) },
        200,
      );
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/posts',
      tags: TAGS,
      policy: requireNotBanned,
      module: 'topics',
      request: { params: IdParam, body: body(PostInputSchema) },
      responses: { 201: json('Posted', PostSchema), ...errors },
    }),
    async (c) =>
      c.json(await posts.create(c.req.valid('param').id, c.req.valid('json'), currentUser(c)), 201),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}/posts/{postId}',
      tags: TAGS,
      policy: requireNotBanned,
      module: 'topics',
      request: { params: PostParams, body: body(EditPostSchema) },
      responses: { 200: json('Updated', PostSchema), ...errors },
    }),
    async (c) => {
      const { id, postId } = c.req.valid('param');
      return c.json(await posts.update(id, postId, c.req.valid('json'), currentUser(c)), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}/posts/{postId}',
      tags: TAGS,
      policy: requireNotBanned,
      module: 'topics',
      request: { params: PostParams },
      responses: noContent,
    }),
    async (c) => {
      const { id, postId } = c.req.valid('param');
      await posts.delete(id, postId, currentUser(c));
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/posts/{postId}/delete-and-ban',
      tags: TAGS,
      policy: requirePermission('topics.manage'),
      module: 'topics',
      request: { params: PostParams },
      responses: {
        200: json('Deleted, and its author banned', z.object({ ok: z.literal(true) })),
        ...errors,
      },
    }),
    async (c) => {
      const { id, postId } = c.req.valid('param');
      await posts.deleteAndBan(id, postId, currentUser(c));
      return c.json({ ok: true as const }, 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/posts/{postId}/reactions',
      tags: TAGS,
      policy: requireAuth,
      module: 'topics',
      request: { params: PostParams },
      responses: { 200: json('Who reacted', UserSummariesResponseSchema), ...errors },
    }),
    async (c) => {
      const { id, postId } = c.req.valid('param');
      return c.json({ users: await posts.reactors(id, postId, currentUser(c)) }, 200);
    },
  );

  for (const [method, isOn] of [
    ['post', true],
    ['delete', false],
  ] as const) {
    router.openapi(
      defineRoute({
        method,
        path: '/{id}/posts/{postId}/reactions',
        tags: TAGS,
        policy: requireNotBanned,
        module: 'topics',
        request: { params: PostParams },
        responses: { 200: json('The post with its new count', PostSchema), ...errors },
      }),
      async (c) => {
        const { id, postId } = c.req.valid('param');
        return c.json(await posts.setReaction(id, postId, isOn, currentUser(c)), 200);
      },
    );
  }

  const steps = [
    ['discuss', requirePermission('topics.manage'), posts.setDiscussed, true],
    ['stop-discussing', requirePermission('topics.manage'), posts.setDiscussed, false],
    ['mark-complete', requireNotBanned, posts.setCompleted, true],
    ['undo-complete', requirePermission('topics.manage'), posts.setCompleted, false],
  ] as const;
  for (const [path, policy, change, value] of steps) {
    router.openapi(
      defineRoute({
        method: 'post',
        path: `/{id}/posts/{postId}/${path}`,
        tags: TAGS,
        policy,
        module: 'topics',
        request: { params: PostParams },
        responses: { 200: json('Updated', PostSchema), ...errors },
      }),
      async (c) => {
        const { id, postId } = c.req.valid('param');
        return c.json(await change.call(posts, id, postId, value, currentUser(c)), 200);
      },
    );
  }

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/posts/{postId}/duplicate',
      tags: TAGS,
      policy: requirePermission('topics.review'),
      module: 'topics',
      request: { params: PostParams, body: body(MarkDuplicateSchema) },
      responses: { 200: json('Marked as double, and completed', PostSchema), ...errors },
    }),
    async (c) => {
      const { id, postId } = c.req.valid('param');
      const original = c.req.valid('json').postId;
      return c.json(await posts.markDuplicate(id, postId, original, currentUser(c)), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/posts/{postId}/undo-duplicate',
      tags: TAGS,
      policy: requirePermission('topics.review'),
      module: 'topics',
      request: { params: PostParams },
      responses: { 200: json('Open again', PostSchema), ...errors },
    }),
    async (c) => {
      const { id, postId } = c.req.valid('param');
      return c.json(await posts.unmarkDuplicate(id, postId, currentUser(c)), 200);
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
