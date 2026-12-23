import {
  CleanupResultSchema,
  StatisticsOverviewQuerySchema,
  StatisticsOverviewSchema,
  StatisticsQuerySchema,
  StatisticsSchema,
} from '@ga-app/shared';
import { OpenAPIHono } from '@hono/zod-openapi';
import { currentUser, errors, json } from '../../core/openapi.js';
import { defineRoute, requireAdmin, requirePermission } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { OverviewRepository } from './overview-repository.js';
import { OverviewService } from './overview-service.js';
import { StatisticsRepository } from './repository.js';
import { StatisticsService } from './service.js';

const tags = ['Statistics'];

export function createStatisticsRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const repo = new StatisticsRepository(deps.prisma);
  const service = new StatisticsService(repo, deps);
  const overview = new OverviewService(new OverviewRepository(deps.prisma), repo);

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
      method: 'get',
      path: '/overview',
      tags,
      policy: requirePermission('statistics.view'),
      request: { query: StatisticsOverviewQuerySchema },
      responses: { 200: json('How the whole app is used', StatisticsOverviewSchema), ...errors },
    }),
    async (c) => c.json(await overview.query(c.req.valid('query'), currentUser(c)), 200),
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
