import {
  AuthUserSchema,
  UpdatePreferencesSchema,
  UserSummariesResponseSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { ensureAppConfiguration, toAuthUserDto } from '../../core/auth/service.js';
import { conflict, notFound } from '../../core/errors.js';
import { jsonFileResponse } from '../../core/http.js';
import { body, currentUser, errors, json } from '../../core/openapi.js';
import {
  defineRoute,
  requireAdmin,
  requireAuth,
  requirePermission,
  withPermissions,
} from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { readOwnData } from './own-data.js';
import { UsersRepository } from './repository.js';

const tags = ['Users'];
const SearchQuery = z.object({ search: z.string().trim().min(2).max(100) });

export function createUsersRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const repo = new UsersRepository(deps.prisma, deps.storage);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      // For giving a badge, and for choosing who answers in a topic.
      policy: requirePermission('badges.manage', 'topics.manage'),
      request: { query: SearchQuery },
      responses: { 200: json('Matching users', UserSummariesResponseSchema), ...errors },
    }),
    async (c) => {
      const users = await repo.search(c.req.valid('query').search.split(/\s+/));
      return c.json({ users }, 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/me/preferences',
      tags,
      policy: requireAuth,
      request: { body: body(UpdatePreferencesSchema) },
      responses: { 200: json('Your account', AuthUserSchema), ...errors },
    }),
    async (c) => {
      const updated = await repo.updatePreferences(currentUser(c).id, c.req.valid('json'));
      const user = await withPermissions(deps.prisma, updated);
      return c.json(toAuthUserDto(user, await ensureAppConfiguration(deps.prisma)), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/me/data',
      tags,
      policy: requireAuth,
      responses: {
        200: { description: 'Everything the app has about you, as a JSON file' },
        ...errors,
      },
    }),
    async (c) =>
      jsonFileResponse(await readOwnData(deps.prisma, currentUser(c).id), 'my-data.json'),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags,
      policy: requireAdmin,
      request: { params: z.object({ id: z.string().min(1) }) },
      responses: { 204: { description: 'Removed' }, ...errors },
    }),
    async (c) => {
      const result = await repo.removeMember(c.req.valid('param').id);
      if (result === 'not-found') throw notFound('USER_NOT_FOUND', 'Member not found');
      if (result === 'is-admin') {
        throw conflict(
          'USER_IS_ADMIN',
          'Take away the administrator role of this member before you remove their data',
        );
      }
      deps.realtime.evictUser(c.req.valid('param').id);
      return c.body(null, 204);
    },
  );

  return router;
}
