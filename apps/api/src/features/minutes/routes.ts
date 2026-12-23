import { OpenAPIHono, z } from '@hono/zod-openapi';
import { docxResponse, markdownResponse } from '../../core/http.js';
import { buildMarkdown } from '../../core/markdown.js';
import { currentUser, errors } from '../../core/openapi.js';
import { defineRoute, requirePermission } from '../../core/permissions/index.js';
import { buildDocx } from '../../core/word.js';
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
      request: {
        params: z.object({ eventId: z.string().min(1) }),
        query: z.object({ format: z.enum(['md', 'docx']).default('md') }),
      },
      responses: {
        200: { description: 'The draft as Markdown (.md) or as a Word document (.docx)' },
        ...errors,
      },
    }),
    async (c) => {
      const { format } = c.req.valid('query');
      const draft = await service.draft(c.req.valid('param').eventId, currentUser(c));
      const fileName = `${draft.title}.${format}`;
      return format === 'docx'
        ? docxResponse(await buildDocx(draft), fileName)
        : markdownResponse(buildMarkdown(draft), fileName);
    },
  );

  return router;
}
