import {
  ApiErrorSchema,
  CreateGaEventSchema,
  GaEventSchema,
  GaEventsListResponseSchema,
  UpdateGaEventSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { defineRoute, requireAuth, requirePermission } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { EventsRepository } from './repository.js';
import { EventsService } from './service.js';

const IdParamSchema = z.object({ id: z.string().min(1) });

export function createEventsRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new EventsService(new EventsRepository(deps.prisma));

  const listRoute = defineRoute({
    method: 'get',
    path: '/',
    tags: ['Events'],
    policy: requireAuth,
    responses: {
      200: {
        description: 'List events (non-archived by default; pass ?all=true for all)',
        content: { 'application/json': { schema: GaEventsListResponseSchema } },
      },
    },
  });

  router.openapi(listRoute, async (c) => {
    const includeArchived = c.req.query('all') === 'true';
    const events = await service.list(includeArchived);
    return c.json({ events }, 200);
  });

  const getRoute = defineRoute({
    method: 'get',
    path: '/{id}',
    tags: ['Events'],
    policy: requireAuth,
    request: { params: IdParamSchema },
    responses: {
      200: {
        description: 'Single event',
        content: { 'application/json': { schema: GaEventSchema } },
      },
      404: {
        description: 'Not found',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(getRoute, async (c) => {
    const { id } = c.req.valid('param');
    const event = await service.getById(id);
    return c.json(event, 200);
  });

  const createRouteDef = defineRoute({
    method: 'post',
    path: '/',
    tags: ['Events'],
    policy: requirePermission('categories.manage'),
    request: {
      body: {
        required: true,
        content: { 'application/json': { schema: CreateGaEventSchema } },
      },
    },
    responses: {
      201: {
        description: 'Created event',
        content: { 'application/json': { schema: GaEventSchema } },
      },
    },
  });

  router.openapi(createRouteDef, async (c) => {
    const created = await service.create(c.req.valid('json'));
    return c.json(created, 201);
  });

  const updateRouteDef = defineRoute({
    method: 'put',
    path: '/{id}',
    tags: ['Events'],
    policy: requirePermission('categories.manage'),
    request: {
      params: IdParamSchema,
      body: {
        required: true,
        content: { 'application/json': { schema: UpdateGaEventSchema } },
      },
    },
    responses: {
      200: {
        description: 'Updated event',
        content: { 'application/json': { schema: GaEventSchema } },
      },
      404: {
        description: 'Not found',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(updateRouteDef, async (c) => {
    const { id } = c.req.valid('param');
    const updated = await service.update(id, c.req.valid('json'));
    return c.json(updated, 200);
  });

  const archiveRouteDef = defineRoute({
    method: 'post',
    path: '/{id}/archive',
    tags: ['Events'],
    policy: requirePermission('categories.manage'),
    request: { params: IdParamSchema },
    responses: {
      200: {
        description: 'Archived event',
        content: { 'application/json': { schema: GaEventSchema } },
      },
    },
  });

  router.openapi(archiveRouteDef, async (c) => {
    const { id } = c.req.valid('param');
    const updated = await service.archive(id);
    return c.json(updated, 200);
  });

  const unarchiveRouteDef = defineRoute({
    method: 'post',
    path: '/{id}/unarchive',
    tags: ['Events'],
    policy: requirePermission('categories.manage'),
    request: { params: IdParamSchema },
    responses: {
      200: {
        description: 'Unarchived event',
        content: { 'application/json': { schema: GaEventSchema } },
      },
    },
  });

  router.openapi(unarchiveRouteDef, async (c) => {
    const { id } = c.req.valid('param');
    const updated = await service.unarchive(id);
    return c.json(updated, 200);
  });

  const deleteRouteDef = defineRoute({
    method: 'delete',
    path: '/{id}',
    tags: ['Events'],
    policy: requirePermission('categories.manage'),
    request: { params: IdParamSchema },
    responses: {
      204: { description: 'Deleted event' },
      409: {
        description: 'Event in use',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(deleteRouteDef, async (c) => {
    const { id } = c.req.valid('param');
    await service.delete(id);
    return c.body(null, 204);
  });

  return router;
}
