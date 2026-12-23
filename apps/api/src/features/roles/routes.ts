import {
  PermissionRoleSchema,
  PermissionRolesResponseSchema,
  SavePermissionRoleSchema,
  VotingRolesResponseSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { body, errors, json } from '../../core/openapi.js';
import { defineRoute, requireAdmin, requireAuth } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { RolesRepository } from './repository.js';
import { RolesService } from './service.js';

const IdParam = z.object({ id: z.string().min(1) });
const tags = ['Permission roles'];

/** Only administrators hand out permissions, so that no role can be used to get a stronger one. */
export function createRolesRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new RolesService(new RolesRepository(deps.prisma), deps.realtime, deps.badges);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requireAdmin,
      responses: { 200: json('All roles with their members', PermissionRolesResponseSchema) },
    }),
    async (c) => c.json({ roles: await service.list() }, 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/voting',
      tags,
      policy: requireAuth,
      responses: {
        200: json(
          'Roles that can be given in one vote, without members',
          VotingRolesResponseSchema,
        ),
      },
    }),
    async (c) => c.json(await service.listForVoting(), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags,
      policy: requireAdmin,
      request: { body: body(SavePermissionRoleSchema) },
      responses: { 201: json('Created role', PermissionRoleSchema), ...errors },
    }),
    async (c) => c.json(await service.save(null, c.req.valid('json')), 201),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}',
      tags,
      policy: requireAdmin,
      request: { params: IdParam, body: body(SavePermissionRoleSchema) },
      responses: { 200: json('Updated role', PermissionRoleSchema), ...errors },
    }),
    async (c) => c.json(await service.save(c.req.valid('param').id, c.req.valid('json')), 200),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags,
      policy: requireAdmin,
      request: { params: IdParam },
      responses: { 204: { description: 'Deleted' }, ...errors },
    }),
    async (c) => {
      await service.delete(c.req.valid('param').id);
      return c.body(null, 204);
    },
  );

  return router;
}
