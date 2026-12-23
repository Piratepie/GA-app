import { PickStartingOrganisationSchema, StartingOrganisationSchema } from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { body, currentUser, errors, json } from '../../core/openapi.js';
import { defineRoute, requireAuth, requirePermission } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { PICK_PERMISSIONS } from './permissions.js';
import { StartingOrganisationRepository } from './repository.js';
import { StartingOrganisationService } from './service.js';

const tags = ['Starting organisation'];
const params = z.object({ eventId: z.string().min(1) });
const responses = {
  200: json('Who is asked first during the event', StartingOrganisationSchema),
  ...errors,
};

export function createStartingOrganisationRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new StartingOrganisationService(
    new StartingOrganisationRepository(deps.prisma),
    deps.realtime,
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{eventId}',
      tags,
      policy: requireAuth,
      module: 'voting',
      request: { params },
      responses,
    }),
    async (c) => c.json(await service.get(c.req.valid('param').eventId, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{eventId}',
      tags,
      policy: requirePermission(...PICK_PERMISSIONS),
      module: 'voting',
      request: { params, body: body(PickStartingOrganisationSchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.pick(c.req.valid('param').eventId, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  return router;
}
