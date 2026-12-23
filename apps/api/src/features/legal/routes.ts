import {
  LegalDocumentSchema,
  LegalDocumentsResponseSchema,
  SaveLegalDocumentSchema,
  SwapLegalDocumentsSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { body, errors, json } from '../../core/openapi.js';
import { defineRoute, publicRoute, requireAdmin } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { LegalRepository } from './repository.js';
import { LegalService } from './service.js';

const tags = ['Legal documents'];
const params = z.object({ id: z.string().min(1) });
const seesDrafts = (c: Context<AppEnv>) => c.get('user')?.isAdmin ?? false;

/** Reading needs no account, because people want to know this before they sign in. */
export function createLegalRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new LegalService(new LegalRepository(deps.prisma));

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: publicRoute,
      responses: {
        200: json(
          'Published documents, in order; administrators also get the drafts',
          LegalDocumentsResponseSchema,
        ),
        ...errors,
      },
    }),
    async (c) => c.json({ documents: await service.list(seesDrafts(c)) }, 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}',
      tags,
      policy: publicRoute,
      request: { params },
      responses: { 200: json('Document', LegalDocumentSchema), ...errors },
    }),
    async (c) => c.json(await service.view(c.req.valid('param').id, seesDrafts(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags,
      policy: requireAdmin,
      request: { body: body(SaveLegalDocumentSchema) },
      responses: { 201: json('Created', LegalDocumentSchema), ...errors },
    }),
    async (c) => c.json(await service.create(c.req.valid('json')), 201),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}',
      tags,
      policy: requireAdmin,
      request: { params, body: body(SaveLegalDocumentSchema) },
      responses: { 200: json('Updated', LegalDocumentSchema), ...errors },
    }),
    async (c) => c.json(await service.update(c.req.valid('param').id, c.req.valid('json')), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/swap-sort',
      tags,
      policy: requireAdmin,
      request: { params, body: body(SwapLegalDocumentsSchema) },
      responses: {
        200: json('All documents, in the new order', LegalDocumentsResponseSchema),
        ...errors,
      },
    }),
    async (c) => {
      const { otherDocumentId } = c.req.valid('json');
      return c.json(
        { documents: await service.swap(c.req.valid('param').id, otherDocumentId) },
        200,
      );
    },
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags,
      policy: requireAdmin,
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
