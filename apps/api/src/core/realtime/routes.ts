import { ApiErrorSchema } from '@ga-app/shared';
import { OpenAPIHono } from '@hono/zod-openapi';
import type { AppDeps, AppEnv } from '../../types.js';
import { unauthorized } from '../errors.js';
import { defineRoute, requireAuth } from '../permissions/index.js';
import { realtimeChannels } from './hub.js';
import { createSseResponse } from './sse.js';

export function createRealtimeRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();

  const userSseRoute = defineRoute({
    method: 'get',
    path: '/user',
    tags: ['Realtime'],
    policy: requireAuth,
    responses: {
      200: {
        description: 'Per-user Server-Sent Events stream',
      },
      401: {
        description: 'Authentication required',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(userSseRoute, (c) => {
    const user = c.get('user');
    if (!user) {
      throw unauthorized();
    }
    return createSseResponse(c, deps.realtime, realtimeChannels.user(user.id));
  });

  return router;
}
