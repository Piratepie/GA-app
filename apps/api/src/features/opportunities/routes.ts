import {
  ApplicationSchema,
  ApplicationsResponseSchema,
  CreateApplicationSchema,
  CreateOpportunitySchema,
  OpportunitiesListResponseSchema,
  OpportunitySchema,
  PaginationQuerySchema,
  ReviewApplicationSchema,
  UpdateApplicationSchema,
  UpdateOpportunitySchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { xlsxResponse } from '../../core/http.js';
import { body, currentUser, errors, json, xlsx } from '../../core/openapi.js';
import {
  defineRoute,
  requireAuth,
  requireNotBanned,
  requireOpportunityEditor,
  requirePermission,
} from '../../core/permissions/index.js';
import { buildXlsx } from '../../core/spreadsheet.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { ApplicationsService } from './applications-service.js';
import { OpportunitiesRepository } from './repository.js';
import { OpportunitiesService } from './service.js';

const tags = ['Opportunities'];
const module = 'opportunities';
const editor = requireOpportunityEditor('id');

const IdParam = z.object({ id: z.string().min(1) });
const ApplicationParams = IdParam.extend({ applicationId: z.string().min(1) });
const ListQuerySchema = PaginationQuerySchema.extend({
  search: z.string().max(200).optional(),
  archivedFromYear: z.coerce.number().int().min(2000).max(3000).optional(),
});
const noContent = { 204: { description: 'Done' }, ...errors };

export function createOpportunitiesRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const repo = new OpportunitiesRepository(deps.prisma);
  const opportunities = new OpportunitiesService(repo, deps);
  const applications = new ApplicationsService(repo, opportunities, deps);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requireAuth,
      module,
      request: { query: ListQuerySchema },
      responses: {
        200: json('Opportunities the user can see', OpportunitiesListResponseSchema),
        ...errors,
      },
    }),
    async (c) => {
      const { search, archivedFromYear, page, pageSize } = c.req.valid('query');
      const list = await opportunities.list(
        currentUser(c),
        {
          ...(search ? { search } : {}),
          ...(archivedFromYear ? { archivedFromYear } : {}),
        },
        { page, pageSize },
      );
      return c.json(list, 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags,
      policy: requirePermission('opportunities.create'),
      module,
      request: { body: body(CreateOpportunitySchema) },
      responses: { 201: json('Created', OpportunitySchema), ...errors },
    }),
    async (c) => c.json(await opportunities.create(c.req.valid('json'), currentUser(c)), 201),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}',
      tags,
      policy: requireAuth,
      module,
      request: { params: IdParam },
      responses: { 200: json('Opportunity', OpportunitySchema), ...errors },
    }),
    async (c) => c.json(await opportunities.view(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}',
      tags,
      policy: editor,
      module,
      request: { params: IdParam, body: body(UpdateOpportunitySchema) },
      responses: { 200: json('Updated', OpportunitySchema), ...errors },
    }),
    async (c) =>
      c.json(
        await opportunities.update(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags,
      policy: requirePermission('opportunities.manage'),
      module,
      request: { params: IdParam },
      responses: noContent,
    }),
    async (c) => {
      await opportunities.delete(c.req.valid('param').id, currentUser(c));
      return c.body(null, 204);
    },
  );

  for (const action of ['open', 'close', 'archive', 'unarchive'] as const) {
    router.openapi(
      defineRoute({
        method: 'post',
        path: `/{id}/${action}`,
        tags,
        policy: editor,
        module,
        request: { params: IdParam },
        responses: { 200: json('Updated', OpportunitySchema), ...errors },
      }),
      async (c) =>
        c.json(await opportunities[action](c.req.valid('param').id, currentUser(c)), 200),
    );
  }

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/duplicate',
      tags,
      policy: requirePermission('opportunities.manage'),
      module,
      request: { params: IdParam },
      responses: { 201: json('The new draft', OpportunitySchema), ...errors },
    }),
    async (c) =>
      c.json(await opportunities.duplicate(c.req.valid('param').id, currentUser(c)), 201),
  );

  // --- Applications ----------------------------------------------------------------------------

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/applications',
      tags,
      policy: requireAuth,
      module,
      request: { params: IdParam },
      responses: {
        200: json('All applications for managers, else only your own', ApplicationsResponseSchema),
        ...errors,
      },
    }),
    async (c) =>
      c.json(
        { applications: await applications.list(c.req.valid('param').id, currentUser(c)) },
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/applications/export',
      tags,
      policy: editor,
      module,
      request: { params: IdParam },
      responses: xlsx,
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      const { name } = await opportunities.requireVisible(id, currentUser(c));
      return xlsxResponse(await buildXlsx(await applications.exportSheets(id)), `${name}.xlsx`);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/applications',
      tags,
      policy: requireNotBanned,
      module,
      request: { params: IdParam, body: body(CreateApplicationSchema) },
      responses: { 201: json('Applied', ApplicationSchema), ...errors },
    }),
    async (c) =>
      c.json(
        await applications.create(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        201,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}/applications/{applicationId}',
      tags,
      policy: requireNotBanned,
      module,
      request: { params: ApplicationParams, body: body(UpdateApplicationSchema) },
      responses: { 200: json('Handed in again', ApplicationSchema), ...errors },
    }),
    async (c) => {
      const { id, applicationId } = c.req.valid('param');
      return c.json(
        await applications.resubmit(id, applicationId, c.req.valid('json'), currentUser(c)),
        200,
      );
    },
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}/applications/{applicationId}',
      tags,
      policy: requireNotBanned,
      module,
      request: { params: ApplicationParams },
      responses: noContent,
    }),
    async (c) => {
      const { id, applicationId } = c.req.valid('param');
      await applications.withdraw(id, applicationId, currentUser(c));
      return c.body(null, 204);
    },
  );

  for (const [action, decision] of [
    ['approve', 'APPROVED'],
    ['reject', 'REJECTED'],
  ] as const) {
    router.openapi(
      defineRoute({
        method: 'post',
        path: `/{id}/applications/{applicationId}/${action}`,
        tags,
        policy: editor,
        module,
        request: { params: ApplicationParams, body: body(ReviewApplicationSchema) },
        responses: { 200: json('Reviewed', ApplicationSchema), ...errors },
      }),
      async (c) => {
        const { id, applicationId } = c.req.valid('param');
        const { reviewMessage } = c.req.valid('json');
        return c.json(
          await applications.review(id, applicationId, decision, reviewMessage, currentUser(c)),
          200,
        );
      },
    );
  }

  return router;
}
