import {
  ApiErrorSchema,
  DecisionImportResultSchema,
  DecisionListQuerySchema,
  DecisionListSchema,
  DecisionSchema,
  RegisterVoteSchema,
  SavePastDecisionSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { bodyLimit } from 'hono/body-limit';
import { badRequest, payloadTooLarge } from '../../core/errors.js';
import { xlsxResponse } from '../../core/http.js';
import { body, currentUser, errors, json, xlsx } from '../../core/openapi.js';
import { defineRoute, requireAuth, requirePermission } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { buildDecisionsTemplate, parseDecisionsFile } from './import.js';
import { DecisionsRepository } from './repository.js';
import { DecisionsService, type PublishedVotesReader } from './service.js';

const tags = ['Decisions'];
const team = requirePermission('decisions.manage');
const params = z.object({ id: z.string().min(1) });
const responses = { 200: json('The decision', DecisionSchema), ...errors };

const importBodyLimit = bodyLimit({
  maxSize: 5 * 1024 * 1024,
  onError: () => {
    throw payloadTooLarge('FILE_TOO_LARGE', 'A file with decisions can be at most 5 MB');
  },
});

export function createDecisionsRoutes(
  deps: AppDeps,
  listVotes: PublishedVotesReader,
): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new DecisionsService(new DecisionsRepository(deps.prisma), listVotes);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requireAuth,
      request: { query: DecisionListQuerySchema },
      responses: { 200: json('Decisions of all assemblies', DecisionListSchema), ...errors },
    }),
    async (c) => c.json(await service.list(c.req.valid('query'), currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags,
      policy: team,
      request: { body: body(SavePastDecisionSchema) },
      responses: { 201: json('The decision', DecisionSchema), ...errors },
    }),
    async (c) => c.json(await service.create(c.req.valid('json'), currentUser(c)), 201),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/import/template',
      tags,
      policy: team,
      responses: xlsx,
    }),
    async () => xlsxResponse(await buildDecisionsTemplate(), 'decisions-template.xlsx'),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/import',
      tags,
      policy: team,
      middleware: [importBodyLimit],
      responses: {
        200: json('How many decisions of the "file" field were new', DecisionImportResultSchema),
        413: json('File too large', ApiErrorSchema),
        ...errors,
      },
    }),
    async (c) => {
      const { file } = await c.req.parseBody();
      if (!(file instanceof File)) {
        throw badRequest('FILE_REQUIRED', 'Multipart form field "file" is required');
      }
      const inputs = await parseDecisionsFile(Buffer.from(await file.arrayBuffer()), file.name);
      return c.json(await service.import(inputs), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}',
      tags,
      policy: requireAuth,
      request: { params },
      responses,
    }),
    async (c) => c.json(await service.get(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}',
      tags,
      policy: team,
      request: { params, body: body(SavePastDecisionSchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.update(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags,
      policy: team,
      request: { params },
      responses: { 204: { description: 'Deleted' }, ...errors },
    }),
    async (c) => {
      await service.delete(c.req.valid('param').id, currentUser(c));
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}/register',
      tags,
      policy: team,
      request: { params, body: body(RegisterVoteSchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.updateVote(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  return router;
}
