import { OpenAPIHono, z } from '@hono/zod-openapi';
import { docxResponse } from '../../core/http.js';
import { currentUser, docx } from '../../core/openapi.js';
import { defineRoute, requirePermission } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { MinutesRepository } from './repository.js';
import { MinutesService, type VoteRecordsReader } from './service.js';

export function createMinutesRoutes(
  deps: AppDeps,
  listVotes: VoteRecordsReader,
): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new MinutesService(new MinutesRepository(deps.prisma), listVotes, deps);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{eventId}',
      tags: ['Agenda'],
      policy: requirePermission('agenda.manage'),
      module: 'agenda',
      request: { params: z.object({ eventId: z.string().min(1) }) },
      responses: docx,
    }),
    async (c) => {
      const { file, name } = await service.draft(c.req.valid('param').eventId, currentUser(c));
      return docxResponse(file, name);
    },
  );

  return router;
}
