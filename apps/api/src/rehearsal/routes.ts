import { RehearsalStatusSchema } from '@ga-app/shared';
import { OpenAPIHono } from '@hono/zod-openapi';
import { errors, json } from '../core/openapi.js';
import { defineRoute, requirePermission } from '../core/permissions/index.js';
import type { AppEnv } from '../types.js';
import type { RehearsalControls } from './controls.js';

const tags = ['Rehearsal'];
const status = { 200: json('Whether a practice GA is running', RehearsalStatusSchema) };

/** Being allowed to take part is a permission of the real app, so it also ends there. */
export const mayJoinRehearsal = requirePermission('rehearsal.join');

/** Starting and ending the practice GA. Mounted in the real app at /api/v1/rehearsal. */
export function createRehearsalRoutes(host: RehearsalControls): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const manage = requirePermission('rehearsal.manage');

  router.openapi(
    defineRoute({ method: 'get', path: '/', tags, policy: mayJoinRehearsal, responses: status }),
    (c) => c.json(host.status(), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags,
      policy: manage,
      responses: { ...status, ...errors },
    }),
    async (c) => c.json(await host.start(), 200),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/',
      tags,
      policy: manage,
      responses: { 204: { description: 'Everything of the practice GA is deleted' }, ...errors },
    }),
    async (c) => {
      await host.stop();
      return c.body(null, 204);
    },
  );

  return router;
}
