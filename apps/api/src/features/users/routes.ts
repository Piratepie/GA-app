import {
  AuthUserSchema,
  UpdatePreferencesSchema,
  UserSummariesResponseSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { ensureAppConfiguration, toAuthUserDto } from '../../core/auth/service.js';
import { body, currentUser, errors, json } from '../../core/openapi.js';
import { defineRoute, requireAdmin, requireAuth } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { UsersRepository } from './repository.js';

const tags = ['Users'];
const SearchQuery = z.object({ search: z.string().trim().min(2).max(100) });

export function createUsersRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const repo = new UsersRepository(deps.prisma);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requireAdmin,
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
      const user = await repo.updatePreferences(currentUser(c).id, c.req.valid('json'));
      return c.json(toAuthUserDto(user, await ensureAppConfiguration(deps.prisma)), 200);
    },
  );

  return router;
}
