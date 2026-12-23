import {
  ActivityCheckSchema,
  ActivityFilterSchema,
  ActivityListSchema,
  ActivityQuerySchema,
  FingerprintSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { xlsxResponse } from '../../core/http.js';
import { errors, json, xlsx } from '../../core/openapi.js';
import { defineRoute, requirePermission } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { ActivityRepository } from './repository.js';
import { ActivityService } from './service.js';

const tags = ['Activity log'];
const policy = requirePermission('activity.view');

/** Reading only. There is no route to change the log, for anybody. */
export function createActivityRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new ActivityService(new ActivityRepository(deps.prisma), deps.activity);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy,
      request: { query: ActivityQuerySchema },
      responses: { 200: json('Who did what, newest first', ActivityListSchema), ...errors },
    }),
    async (c) => c.json(await service.list(c.req.valid('query')), 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/check',
      tags,
      policy,
      request: { query: z.object({ fingerprint: FingerprintSchema.optional() }) },
      responses: { 200: json('Whether the log is complete', ActivityCheckSchema), ...errors },
    }),
    async (c) => c.json(await service.check(c.req.valid('query').fingerprint), 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/export',
      tags,
      policy,
      request: { query: ActivityFilterSchema },
      responses: xlsx,
    }),
    async (c) => xlsxResponse(await service.export(c.req.valid('query')), 'activity-log.xlsx'),
  );

  return router;
}
