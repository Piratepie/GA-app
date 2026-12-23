import {
  ApiErrorSchema,
  CategoriesListResponseSchema,
  CategorySchema,
  CreateCategorySchema,
  UpdateCategorySchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { defineRoute, requireAuth, requirePermission } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { CategoriesRepository } from './repository.js';
import { CategoriesService } from './service.js';

const IdParamSchema = z.object({ id: z.string().min(1) });

export function createCategoriesRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new CategoriesService(new CategoriesRepository(deps.prisma));

  const listRoute = defineRoute({
    method: 'get',
    path: '/',
    tags: ['Categories'],
    policy: requireAuth,
    responses: {
      200: {
        description: 'List categories (non-archived by default; pass ?all=true for all)',
        content: { 'application/json': { schema: CategoriesListResponseSchema } },
      },
    },
  });

  router.openapi(listRoute, async (c) => {
    const includeArchived = c.req.query('all') === 'true';
    const categories = await service.list(includeArchived);
    return c.json({ categories }, 200);
  });

  const getRoute = defineRoute({
    method: 'get',
    path: '/{id}',
    tags: ['Categories'],
    policy: requireAuth,
    request: { params: IdParamSchema },
    responses: {
      200: {
        description: 'Single category',
        content: { 'application/json': { schema: CategorySchema } },
      },
      404: {
        description: 'Not found',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(getRoute, async (c) => {
    const { id } = c.req.valid('param');
    const category = await service.getById(id);
    return c.json(category, 200);
  });

  const createRouteDef = defineRoute({
    method: 'post',
    path: '/',
    tags: ['Categories'],
    policy: requirePermission('categories.manage'),
    request: {
      body: {
        required: true,
        content: { 'application/json': { schema: CreateCategorySchema } },
      },
    },
    responses: {
      201: {
        description: 'Created category',
        content: { 'application/json': { schema: CategorySchema } },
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
    tags: ['Categories'],
    policy: requirePermission('categories.manage'),
    request: {
      params: IdParamSchema,
      body: {
        required: true,
        content: { 'application/json': { schema: UpdateCategorySchema } },
      },
    },
    responses: {
      200: {
        description: 'Updated category',
        content: { 'application/json': { schema: CategorySchema } },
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
    tags: ['Categories'],
    policy: requirePermission('categories.manage'),
    request: { params: IdParamSchema },
    responses: {
      200: {
        description: 'Archived category',
        content: { 'application/json': { schema: CategorySchema } },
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
    tags: ['Categories'],
    policy: requirePermission('categories.manage'),
    request: { params: IdParamSchema },
    responses: {
      200: {
        description: 'Unarchived category',
        content: { 'application/json': { schema: CategorySchema } },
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
    tags: ['Categories'],
    policy: requirePermission('categories.manage'),
    request: { params: IdParamSchema },
    responses: {
      204: { description: 'Deleted category' },
      409: {
        description: 'Category in use',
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
