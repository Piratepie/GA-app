import {
  EnterRehearsalSchema,
  PracticeActionResponseSchema,
  PracticePeopleResponseSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { setSessionCookie } from '../core/auth/session-service.js';
import { body, errors, json } from '../core/openapi.js';
import { defineRoute, publicRoute, requirePermission } from '../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../types.js';
import type { PracticeRequest } from './practice-client.js';
import { PracticeService } from './practice-service.js';

const tags = ['Rehearsal'];
const IdParam = z.object({ id: z.string().min(1) });

/**
 * Exists only inside the practice GA, at /rehearsal/api/v1/practice. "Public" means without having
 * chosen a practice person yet: the real app has already checked who sends the request.
 */
export function createPracticeRoutes(deps: AppDeps, request: PracticeRequest): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new PracticeService(deps, request);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/people',
      tags,
      policy: publicRoute,
      responses: { 200: json('Everybody one can play', PracticePeopleResponseSchema) },
    }),
    async (c) => c.json({ people: await service.listPeople() }, 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/enter',
      tags,
      policy: publicRoute,
      request: { body: body(EnterRehearsalSchema) },
      responses: { 204: { description: 'Signed in as this person' }, ...errors },
    }),
    async (c) => {
      const { personId } = c.req.valid('json');
      const token = await service.enter(personId, c.get('session')?.id ?? null);
      setSessionCookie(c, token, deps.env);
      return c.body(null, 204);
    },
  );

  const actions = {
    '/voting-sessions/{id}/vote': (id: string) => service.vote(id),
    '/voting-sessions/{id}/check-in': (id: string) => service.checkIn(id),
    '/agenda/{id}/speakers': (id: string) => service.askToSpeak(id),
    '/topics/{id}/messages': (id: string) => service.writeMessages(id),
  };
  for (const [path, run] of Object.entries(actions)) {
    router.openapi(
      defineRoute({
        method: 'post',
        path,
        tags,
        policy: requirePermission('rehearsal.manage'),
        request: { params: IdParam },
        responses: {
          200: json('How many practice delegates did it', PracticeActionResponseSchema),
          ...errors,
        },
      }),
      async (c) => c.json({ count: await run(c.req.valid('param').id) }, 200),
    );
  }

  return router;
}
