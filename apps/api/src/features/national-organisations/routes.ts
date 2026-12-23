import {
  ApiErrorSchema,
  NationalOrganisationListSchema,
  NationalOrganisationSchema,
  SaveNationalOrganisationSchema,
  UpdateOrganisationValuesSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { bodyLimit } from 'hono/body-limit';
import { badRequest, payloadTooLarge } from '../../core/errors.js';
import { xlsxResponse } from '../../core/http.js';
import { body, errors, json, xlsx } from '../../core/openapi.js';
import { defineRoute, requireAuth, requirePermission } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { NationalOrganisationsRepository } from './repository.js';
import { NationalOrganisationsService } from './service.js';
import { buildOrganisationsFile, parseOrganisationsFile } from './spreadsheet.js';

const tags = ['National Organisations'];
const team = requirePermission('organisations.manage');
const params = z.object({ id: z.string().min(1) });
const list = json('All National Organisations, by name', NationalOrganisationListSchema);
const importBodyLimit = bodyLimit({
  maxSize: 1024 * 1024,
  onError: () => {
    throw payloadTooLarge('FILE_TOO_LARGE', 'The file can be at most 1 MB');
  },
});

export function createNationalOrganisationsRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new NationalOrganisationsService(
    new NationalOrganisationsRepository(deps.prisma),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requireAuth,
      responses: { 200: list, ...errors },
    }),
    async (c) => c.json({ organisations: await service.list() }, 200),
  );

  router.openapi(
    defineRoute({ method: 'get', path: '/export', tags, policy: team, responses: xlsx }),
    async () =>
      xlsxResponse(
        await buildOrganisationsFile(await service.list()),
        'national-organisations.xlsx',
      ),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/import',
      tags,
      policy: team,
      middleware: [importBodyLimit],
      responses: {
        200: json('The list after importing the "file" field', NationalOrganisationListSchema),
        413: json('File too large', ApiErrorSchema),
        ...errors,
      },
    }),
    async (c) => {
      const { file } = await c.req.parseBody();
      if (!(file instanceof File)) {
        throw badRequest('FILE_REQUIRED', 'Multipart form field "file" is required');
      }
      const rows = await parseOrganisationsFile(Buffer.from(await file.arrayBuffer()), file.name);
      return c.json({ organisations: await service.import(rows) }, 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/values',
      tags,
      policy: team,
      request: { body: body(UpdateOrganisationValuesSchema) },
      responses: { 200: list, ...errors },
    }),
    async (c) => c.json({ organisations: await service.updateValues(c.req.valid('json')) }, 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags,
      policy: team,
      request: { body: body(SaveNationalOrganisationSchema) },
      responses: { 201: json('The new one', NationalOrganisationSchema), ...errors },
    }),
    async (c) => c.json(await service.create(c.req.valid('json')), 201),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}',
      tags,
      policy: team,
      request: { params, body: body(SaveNationalOrganisationSchema) },
      responses: { 200: json('The changed one', NationalOrganisationSchema), ...errors },
    }),
    async (c) => c.json(await service.update(c.req.valid('param').id, c.req.valid('json')), 200),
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
      await service.delete(c.req.valid('param').id);
      return c.body(null, 204);
    },
  );

  return router;
}
