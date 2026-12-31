import {
  AnswerProxySchema,
  DelegationLetterQuerySchema,
  DelegationListSchema,
  DelegationSchema,
  ReviewDelegationSchema,
  SaveDelegationSchema,
  SignDelegationSchema,
  UserSummariesResponseSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { docxResponse } from '../../core/http.js';
import { body, currentUser, errors, json } from '../../core/openapi.js';
import { defineRoute, requireAuth, requirePermission } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { DelegationsRepository } from './repository.js';
import { DelegationsService } from './service.js';

const tags = ['Delegations'];
const submitter = requirePermission('delegations.submit');
const team = requirePermission('delegations.manage');
const params = z.object({ id: z.string().min(1) });
const responses = { 200: json('The registration', DelegationSchema), ...errors };

/** Who represents each National Organisation at an assembly, and who casts its vote. */
export function createDelegationsRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new DelegationsService(new DelegationsRepository(deps.prisma), deps);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requireAuth,
      module: 'voting',
      request: { query: z.object({ eventId: z.string().min(1).optional() }) },
      responses: { 200: json('What the user may see of it', DelegationListSchema), ...errors },
    }),
    async (c) => c.json(await service.list(c.req.valid('query').eventId, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/people',
      tags,
      policy: submitter,
      module: 'voting',
      request: { query: z.object({ search: z.string().max(200) }) },
      responses: { 200: json('Members to choose from', UserSummariesResponseSchema), ...errors },
    }),
    async (c) => c.json({ users: await service.findPeople(c.req.valid('query').search) }, 200),
  );

  // It only has names that they can already look up, so it can be of any organisation.
  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{eventId}/letter',
      tags,
      policy: submitter,
      module: 'voting',
      request: {
        params: z.object({ eventId: z.string().min(1) }),
        query: DelegationLetterQuerySchema,
      },
      responses: { 200: { description: 'The letter to sign, as a Word document' }, ...errors },
    }),
    async (c) => {
      const { name, file } = await service.letter(
        c.req.valid('param').eventId,
        c.req.valid('query'),
      );
      return docxResponse(file, `${name}.docx`);
    },
  );

  // The service checks that it is their own organisation.
  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{eventId}/{organisationId}',
      tags,
      policy: submitter,
      module: 'voting',
      request: {
        params: z.object({ eventId: z.string().min(1), organisationId: z.string().min(1) }),
        body: body(SaveDelegationSchema),
      },
      responses,
    }),
    async (c) => {
      const { eventId, organisationId } = c.req.valid('param');
      return c.json(
        await service.save(eventId, organisationId, c.req.valid('json'), currentUser(c)),
        200,
      );
    },
  );

  // The service checks that it is their own organisation.
  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/signature',
      tags,
      policy: submitter,
      module: 'voting',
      request: { params, body: body(SignDelegationSchema) },
      responses,
    }),
    async (c) =>
      c.json(await service.sign(c.req.valid('param').id, c.req.valid('json'), currentUser(c)), 200),
  );

  // Anybody can hold a proxy, so the service checks that it is theirs.
  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/proxy-answer',
      tags,
      policy: requireAuth,
      module: 'voting',
      request: { params, body: body(AnswerProxySchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.answerProxy(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/review',
      tags,
      policy: team,
      module: 'voting',
      request: { params, body: body(ReviewDelegationSchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.review(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags,
      policy: team,
      module: 'voting',
      request: { params },
      responses: { 204: { description: 'Deleted' }, ...errors },
    }),
    async (c) => {
      await service.delete(c.req.valid('param').id);
      return c.body(null, 204);
    },
  );

  return router;
}
