import {
  AddAgendaItemSchema,
  AgendaAmendmentListSchema,
  AgendaChangesSchema,
  AgendaImportPreviewSchema,
  AgendaItemContextSchema,
  AgendaSchema,
  AnswerAgendaAmendmentSchema,
  ApiErrorSchema,
  OrderAgendaSchema,
  ProposeAgendaAmendmentSchema,
  PublishAgendaSchema,
  SaveAgendaItemContextSchema,
  SetCurrentAgendaItemSchema,
  TickAgendaItemSchema,
  UpdateAgendaItemSchema,
  UpdateAgendaSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { bodyLimit } from 'hono/body-limit';
import { badRequest, payloadTooLarge } from '../../core/errors.js';
import { xlsxResponse } from '../../core/http.js';
import { body, currentUser, errors, json, xlsx } from '../../core/openapi.js';
import {
  defineRoute,
  requireAuth,
  requireNotBanned,
  requirePermission,
} from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { AgendaRepository } from './repository.js';
import { AgendaService } from './service.js';

const tags = ['Agenda'];
const chair = requirePermission('agenda.manage');
/** The service checks the right to propose, because it can depend on the event. */
const proposer = requireNotBanned;
const EventParam = z.object({ eventId: z.string().min(1) });
const ItemParam = z.object({ id: z.string().min(1) });
const VersionParam = EventParam.extend({ id: z.string().min(1) });
const contextResponses = {
  200: json('The context of the item', AgendaItemContextSchema),
  ...errors,
};
const AmendmentParam = EventParam.extend({ id: z.string().min(1) });
const amendmentResponses = {
  200: json('The procedural questions of the event', AgendaAmendmentListSchema),
  ...errors,
};
/** Every change answers with the whole agenda, so that the screen is right at once. */
const responses = { 200: json('The agenda of the event', AgendaSchema), ...errors };

const importBodyLimit = bodyLimit({
  maxSize: 1024 * 1024,
  onError: () => {
    throw payloadTooLarge('FILE_TOO_LARGE', 'The file can be at most 1 MB');
  },
});
const tooLarge = { 413: json('File too large', ApiErrorSchema) };

async function fileOf({ req }: { req: { parseBody: () => Promise<Record<string, unknown>> } }) {
  const { file } = await req.parseBody();
  if (!(file instanceof File)) {
    throw badRequest('FILE_REQUIRED', 'Multipart form field "file" is required');
  }
  return { name: file.name, content: Buffer.from(await file.arrayBuffer()) };
}

export function createAgendaRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new AgendaService(new AgendaRepository(deps.prisma), deps);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requireAuth,
      module: 'agenda',
      request: { query: z.object({ eventId: z.string().min(1).optional() }) },
      responses,
    }),
    async (c) => c.json(await service.read(c.req.valid('query').eventId, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/items/{id}',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: ItemParam, body: body(UpdateAgendaItemSchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.updateItem(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/items/{id}/context',
      tags,
      policy: requireAuth,
      module: 'agenda',
      request: { params: ItemParam },
      responses: contextResponses,
    }),
    async (c) => c.json(await service.getContext(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/items/{id}/context',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: ItemParam, body: body(SaveAgendaItemContextSchema) },
      responses: contextResponses,
    }),
    async (c) =>
      c.json(
        await service.updateContext(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/items/{id}',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: ItemParam },
      responses,
    }),
    async (c) => c.json(await service.deleteItem(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/items/{id}/done',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: ItemParam, body: body(TickAgendaItemSchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.tick(c.req.valid('param').id, c.req.valid('json').isDone, currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{eventId}/export',
      tags,
      policy: requireAuth,
      module: 'agenda',
      request: { params: EventParam },
      responses: xlsx,
    }),
    async (c) => {
      const { file, name } = await service.export(c.req.valid('param').eventId, currentUser(c));
      return xlsxResponse(file, name);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{eventId}/import/preview',
      tags,
      policy: chair,
      module: 'agenda',
      middleware: [importBodyLimit],
      request: { params: EventParam },
      responses: {
        200: json('The agenda as the "file" field would make it', AgendaImportPreviewSchema),
        ...tooLarge,
        ...errors,
      },
    }),
    async (c) =>
      c.json(await service.previewImport(c.req.valid('param').eventId, await fileOf(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{eventId}/import',
      tags,
      policy: chair,
      module: 'agenda',
      middleware: [importBodyLimit],
      request: { params: EventParam },
      responses: { ...responses, ...tooLarge },
    }),
    async (c) =>
      c.json(
        await service.import(c.req.valid('param').eventId, await fileOf(c), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{eventId}/versions/{id}/restore',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: VersionParam },
      responses,
    }),
    async (c) => {
      const { eventId, id } = c.req.valid('param');
      return c.json(await service.restore(eventId, id, currentUser(c)), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{eventId}/changes',
      tags,
      policy: requireAuth,
      module: 'agenda',
      request: { params: EventParam },
      responses: {
        200: json('What the team sent out and the assembly changed', AgendaChangesSchema),
        ...errors,
      },
    }),
    async (c) =>
      c.json(await service.listChanges(c.req.valid('param').eventId, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{eventId}',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: EventParam, body: body(UpdateAgendaSchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.update(c.req.valid('param').eventId, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{eventId}',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: EventParam },
      responses,
    }),
    async (c) => c.json(await service.delete(c.req.valid('param').eventId, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{eventId}/publications',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: EventParam, body: body(PublishAgendaSchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.publications.publish(
          c.req.valid('param').eventId,
          c.req.valid('json'),
          currentUser(c),
        ),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{eventId}/items',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: EventParam, body: body(AddAgendaItemSchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.addItem(c.req.valid('param').eventId, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{eventId}/order',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: EventParam, body: body(OrderAgendaSchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.order(c.req.valid('param').eventId, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{eventId}/current',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: EventParam, body: body(SetCurrentAgendaItemSchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.setCurrent(c.req.valid('param').eventId, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{eventId}/amendments',
      tags,
      policy: requireAuth,
      module: 'agenda',
      request: { params: EventParam },
      responses: amendmentResponses,
    }),
    async (c) =>
      c.json(await service.amendments.list(c.req.valid('param').eventId, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{eventId}/amendments',
      tags,
      policy: proposer,
      module: 'agenda',
      request: { params: EventParam, body: body(ProposeAgendaAmendmentSchema) },
      responses: amendmentResponses,
    }),
    async (c) =>
      c.json(
        await service.amendments.propose(
          c.req.valid('param').eventId,
          c.req.valid('json'),
          currentUser(c),
        ),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{eventId}/amendments/{id}',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: AmendmentParam, body: body(AnswerAgendaAmendmentSchema) },
      responses: amendmentResponses,
    }),
    async (c) => {
      const { eventId, id } = c.req.valid('param');
      return c.json(
        await service.amendments.answer(eventId, id, c.req.valid('json'), currentUser(c)),
        200,
      );
    },
  );

  // Only for the person who made it; the chair answers one with the route above.
  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{eventId}/amendments/{id}',
      tags,
      policy: proposer,
      module: 'agenda',
      request: { params: AmendmentParam },
      responses: amendmentResponses,
    }),
    async (c) => {
      const { eventId, id } = c.req.valid('param');
      return c.json(await service.amendments.withdraw(eventId, id, currentUser(c)), 200);
    },
  );

  return router;
}
