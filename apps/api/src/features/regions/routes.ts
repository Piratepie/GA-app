import { RegionListSchema, RegionSchema, SaveRegionSchema } from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { body, errors, json } from '../../core/openapi.js';
import { defineRoute, requireAdmin } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { RegionsRepository } from './repository.js';
import { RegionsService } from './service.js';

const tags = ['Regions'];
const params = z.object({ id: z.string().min(1) });

/** Only for administrators, because a region decides whose registrations its coordinators can see. */
export function createRegionsRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new RegionsService(new RegionsRepository(deps.prisma));

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requireAdmin,
      responses: { 200: json('All regions, by name', RegionListSchema), ...errors },
    }),
    async (c) => c.json({ regions: await service.list() }, 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags,
      policy: requireAdmin,
      request: { body: body(SaveRegionSchema) },
      responses: { 201: json('The new region', RegionSchema), ...errors },
    }),
    async (c) => c.json(await service.save(null, c.req.valid('json')), 201),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}',
      tags,
      policy: requireAdmin,
      request: { params, body: body(SaveRegionSchema) },
      responses: { 200: json('The changed region', RegionSchema), ...errors },
    }),
    async (c) => c.json(await service.save(c.req.valid('param').id, c.req.valid('json')), 200),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags,
      policy: requireAdmin,
      request: { params },
      responses: { 204: { description: 'Deleted' }, ...errors },
    }),
    async (c) => {
      await service.delete(c.req.valid('param').id);
      return c.body(null, 204);
    },
  );

  return router;
}
