import {
  AgendaSchema,
  OrderAgendaSchema,
  RequestFloorSchema,
  SaveAgendaItemSchema,
  SetCurrentAgendaItemSchema,
  UpdateAgendaSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { body, currentUser, errors, json } from '../../core/openapi.js';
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
const EventParam = z.object({ eventId: z.string().min(1) });
const ItemParam = z.object({ id: z.string().min(1) });
const SpeakerParam = EventParam.extend({ id: z.string().min(1) });
/** Every change answers with the whole agenda, so that the screen is right at once. */
const responses = { 200: json('The agenda of the event', AgendaSchema), ...errors };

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
      request: { params: ItemParam, body: body(SaveAgendaItemSchema) },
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
      method: 'post',
      path: '/{eventId}/items',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: EventParam, body: body(SaveAgendaItemSchema) },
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
        await service.order(
          c.req.valid('param').eventId,
          c.req.valid('json').itemIds,
          currentUser(c),
        ),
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
      method: 'post',
      path: '/{eventId}/speakers',
      tags,
      policy: requireNotBanned,
      module: 'agenda',
      request: { params: EventParam, body: body(RequestFloorSchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.requestFloor(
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
      path: '/{eventId}/speakers/finish',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: EventParam },
      responses,
    }),
    async (c) => c.json(await service.endSpeech(c.req.valid('param').eventId, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{eventId}/speakers/{id}/call',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: SpeakerParam },
      responses,
    }),
    async (c) => {
      const { eventId, id } = c.req.valid('param');
      return c.json(await service.giveFloor(eventId, id, currentUser(c)), 200);
    },
  );

  // Members take back their own request with this one; the service checks whose it is.
  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{eventId}/speakers/{id}',
      tags,
      policy: requireNotBanned,
      module: 'agenda',
      request: { params: SpeakerParam },
      responses,
    }),
    async (c) => {
      const { eventId, id } = c.req.valid('param');
      return c.json(await service.removeSpeaker(eventId, id, currentUser(c)), 200);
    },
  );

  return router;
}
