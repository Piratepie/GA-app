import { OpenAPIHono, z } from '@hono/zod-openapi';
import { defineRoute, requireAuth } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { ExampleRepository } from './repository.js';
import { ExampleService } from './service.js';

const ExampleSummarySchema = z.object({
  activeCategories: z.number().int().nonnegative(),
});

export function createExampleRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new ExampleService(new ExampleRepository(deps.prisma));

  const summaryRoute = defineRoute({
    method: 'get',
    path: '/summary',
    tags: ['Example'],
    policy: requireAuth,
    module: 'dashboard',
    responses: {
      200: {
        description: 'Example feature summary',
        content: { 'application/json': { schema: ExampleSummarySchema } },
      },
    },
  });

  router.openapi(summaryRoute, async (c) => {
    const summary = await service.getSummary();
    return c.json(summary, 200);
  });

  return router;
}
