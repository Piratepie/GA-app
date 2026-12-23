import {
  CommunicationSchema,
  CommunicationsListResponseSchema,
  CommunicationsQuerySchema,
  DeadlineSchema,
  DeadlinesListResponseSchema,
  SaveCommunicationSchema,
  SaveDeadlineSchema,
  SaveUsefulLinkSchema,
  SwapUsefulLinksSchema,
  UsefulLinkSchema,
  UsefulLinksResponseSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { body, currentUser, errors, json } from '../../core/openapi.js';
import { defineRoute, requireAuth, requirePermission } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { DashboardRepository } from './repository.js';
import { DashboardService } from './service.js';

const tags = ['Dashboard'];
const module = 'dashboard';
const manager = requirePermission('dashboard.manage');
const editor = requirePermission('news.manage');

const params = z.object({ id: z.string().min(1) });
const YearQuery = z.object({ year: z.coerce.number().int().min(2000).max(3000).optional() });
const noContent = { 204: { description: 'Deleted' }, ...errors };

const createService = (deps: AppDeps) =>
  new DashboardService(new DashboardRepository(deps.prisma), deps);

export function createCommunicationsRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = createService(deps);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requireAuth,
      module,
      request: { query: CommunicationsQuerySchema },
      responses: {
        200: json(
          'Current communications, or all of one year including the archived ones',
          CommunicationsListResponseSchema,
        ),
        ...errors,
      },
    }),
    async (c) =>
      c.json(await service.listCommunications(currentUser(c), c.req.valid('query')), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags,
      policy: editor,
      module,
      request: { body: body(SaveCommunicationSchema) },
      responses: { 201: json('Created', CommunicationSchema), ...errors },
    }),
    async (c) => c.json(await service.createCommunication(c.req.valid('json')), 201),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}',
      tags,
      policy: requireAuth,
      module,
      request: { params },
      responses: { 200: json('Communication', CommunicationSchema), ...errors },
    }),
    async (c) =>
      c.json(await service.viewCommunication(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}',
      tags,
      policy: editor,
      module,
      request: { params, body: body(SaveCommunicationSchema) },
      responses: { 200: json('Updated', CommunicationSchema), ...errors },
    }),
    async (c) =>
      c.json(await service.updateCommunication(c.req.valid('param').id, c.req.valid('json')), 200),
  );

  for (const action of ['archive', 'unarchive'] as const) {
    router.openapi(
      defineRoute({
        method: 'post',
        path: `/{id}/${action}`,
        tags,
        policy: editor,
        module,
        request: { params },
        responses: { 200: json('Updated', CommunicationSchema), ...errors },
      }),
      async (c) =>
        c.json(
          await service.archiveCommunication(c.req.valid('param').id, action === 'archive'),
          200,
        ),
    );
  }

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags,
      policy: editor,
      module,
      request: { params },
      responses: noContent,
    }),
    async (c) => {
      await service.deleteCommunication(c.req.valid('param').id);
      return c.body(null, 204);
    },
  );

  return router;
}

export function createDeadlinesRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = createService(deps);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requireAuth,
      module,
      request: { query: YearQuery },
      responses: {
        200: json('Upcoming deadlines, or all of one year', DeadlinesListResponseSchema),
        ...errors,
      },
    }),
    async (c) =>
      c.json(await service.listDeadlines(currentUser(c), c.req.valid('query').year), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags,
      policy: manager,
      module,
      request: { body: body(SaveDeadlineSchema) },
      responses: { 201: json('Created', DeadlineSchema), ...errors },
    }),
    async (c) => c.json(await service.createDeadline(c.req.valid('json')), 201),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}',
      tags,
      policy: manager,
      module,
      request: { params, body: body(SaveDeadlineSchema) },
      responses: { 200: json('Updated', DeadlineSchema), ...errors },
    }),
    async (c) =>
      c.json(await service.updateDeadline(c.req.valid('param').id, c.req.valid('json')), 200),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags,
      policy: manager,
      module,
      request: { params },
      responses: noContent,
    }),
    async (c) => {
      await service.deleteDeadline(c.req.valid('param').id);
      return c.body(null, 204);
    },
  );

  return router;
}

export function createUsefulLinksRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = createService(deps);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requireAuth,
      module,
      responses: { 200: json('Useful links, in order', UsefulLinksResponseSchema), ...errors },
    }),
    async (c) => c.json({ links: await service.listLinks(currentUser(c)) }, 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags,
      policy: manager,
      module,
      request: { body: body(SaveUsefulLinkSchema) },
      responses: { 201: json('Created', UsefulLinkSchema), ...errors },
    }),
    async (c) => c.json(await service.createLink(c.req.valid('json')), 201),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}',
      tags,
      policy: manager,
      module,
      request: { params, body: body(SaveUsefulLinkSchema) },
      responses: { 200: json('Updated', UsefulLinkSchema), ...errors },
    }),
    async (c) =>
      c.json(await service.updateLink(c.req.valid('param').id, c.req.valid('json')), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/swap-sort',
      tags,
      policy: manager,
      module,
      request: { params, body: body(SwapUsefulLinksSchema) },
      responses: { 200: json('All links, in the new order', UsefulLinksResponseSchema), ...errors },
    }),
    async (c) =>
      c.json(
        {
          links: await service.swapLinks(c.req.valid('param').id, c.req.valid('json').otherLinkId),
        },
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags,
      policy: manager,
      module,
      request: { params },
      responses: noContent,
    }),
    async (c) => {
      await service.deleteLink(c.req.valid('param').id);
      return c.body(null, 204);
    },
  );

  return router;
}
