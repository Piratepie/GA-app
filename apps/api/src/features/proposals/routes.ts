import {
  DecideProposalSchema,
  ProposalListSchema,
  ProposalSchema,
  ReviewProposalSchema,
  SubmitProposalSchema,
  UpdateProposalSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { body, currentUser, errors, json } from '../../core/openapi.js';
import { defineRoute, requireAuth, requirePermission } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { ProposalsRepository } from './repository.js';
import { ProposalsService } from './service.js';

const tags = ['Proposals'];
const proposer = requirePermission('proposals.submit');
const team = requirePermission('proposals.manage');
const params = z.object({ id: z.string().min(1) });
const responses = { 200: json('The proposal', ProposalSchema), ...errors };

export function createProposalsRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new ProposalsService(new ProposalsRepository(deps.prisma), deps);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requireAuth,
      module: 'proposals',
      request: { query: z.object({ eventId: z.string().min(1).optional() }) },
      responses: {
        200: json('Proposals, amendments and deadlines', ProposalListSchema),
        ...errors,
      },
    }),
    async (c) => c.json(await service.list(c.req.valid('query').eventId, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags,
      policy: proposer,
      module: 'proposals',
      request: { body: body(SubmitProposalSchema) },
      responses: { 201: json('The proposal, waiting for a check', ProposalSchema), ...errors },
    }),
    async (c) => c.json(await service.submit(c.req.valid('json'), currentUser(c)), 201),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}',
      tags,
      policy: requireAuth,
      module: 'proposals',
      request: { params },
      responses,
    }),
    async (c) => c.json(await service.read(c.req.valid('param').id, currentUser(c)), 200),
  );

  // The service checks that it is their own proposal.
  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}',
      tags,
      policy: proposer,
      module: 'proposals',
      request: { params, body: body(UpdateProposalSchema) },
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
      method: 'post',
      path: '/{id}/withdraw',
      tags,
      policy: proposer,
      module: 'proposals',
      request: { params },
      responses,
    }),
    async (c) => c.json(await service.withdraw(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/review',
      tags,
      policy: team,
      module: 'proposals',
      request: { params, body: body(ReviewProposalSchema) },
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
      method: 'put',
      path: '/{id}/decision',
      tags,
      policy: team,
      module: 'proposals',
      request: { params, body: body(DecideProposalSchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.decide(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags,
      policy: team,
      module: 'proposals',
      request: { params },
      responses: { 204: { description: 'Deleted' }, ...errors },
    }),
    async (c) => {
      await service.delete(c.req.valid('param').id, currentUser(c));
      return c.body(null, 204);
    },
  );

  return router;
}
