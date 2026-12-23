import { PublishWeightsSchema, VotingWeightsSchema } from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { xlsxResponse } from '../../core/http.js';
import { body, currentUser, errors, json, xlsx } from '../../core/openapi.js';
import { defineRoute, requireAuth, requirePermission } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { VotingWeightsRepository } from './repository.js';
import { VotingWeightsService } from './service.js';

const tags = ['Voting weights'];
const team = requirePermission('organisations.manage');
const params = z.object({ eventId: z.string().min(1) });
const responses = { 200: json('The weights of one assembly', VotingWeightsSchema), ...errors };

export function createVotingWeightsRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new VotingWeightsService(new VotingWeightsRepository(deps.prisma));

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
    async (c) => c.json(await service.get(c.req.valid('param').eventId), 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{eventId}/export',
      tags,
      policy: requireAuth,
      module: 'voting',
      request: { params },
      responses: xlsx,
    }),
    async (c) => {
      const { file, name } = await service.export(c.req.valid('param').eventId);
      return xlsxResponse(file, name);
    },
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{eventId}',
      tags,
      policy: team,
      module: 'voting',
      request: { params, body: body(PublishWeightsSchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.publish(c.req.valid('param').eventId, c.req.valid('json'), currentUser(c).id),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{eventId}',
      tags,
      policy: team,
      module: 'voting',
      request: { params },
      responses: { 204: { description: 'Withdrawn' }, ...errors },
    }),
    async (c) => {
      await service.withdraw(c.req.valid('param').eventId);
      return c.body(null, 204);
    },
  );

  return router;
}
