import { CleanupResultSchema, StatisticsQuerySchema, StatisticsSchema } from '@ga-app/shared';
import { OpenAPIHono } from '@hono/zod-openapi';
import { errors, json } from '../../core/openapi.js';
import { defineRoute, requireAdmin, requirePermission } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { StatisticsRepository } from './repository.js';
import { StatisticsService } from './service.js';

const tags = ['Statistics'];

export function createStatisticsRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new StatisticsService(new StatisticsRepository(deps.prisma), deps);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requirePermission('statistics.view'),
      request: { query: StatisticsQuerySchema },
      responses: { 200: json('How many people read something', StatisticsSchema), ...errors },
    }),
    async (c) => c.json(await service.query(c.req.valid('query')), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/cleanup',
      tags,
      policy: requireAdmin,
      responses: { 200: json('How much was deleted', CleanupResultSchema), ...errors },
    }),
    async (c) => c.json(await service.cleanUp(), 200),
  );

  return router;
}
