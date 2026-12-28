import {
  AddAgendaItemSchema,
  AgendaAmendmentListSchema,
  AgendaChangesSchema,
  AgendaItemContextSchema,
  AgendaSchema,
  AnswerAgendaAmendmentSchema,
  CoverQuestionSchema,
  OrderAgendaSchema,
  ProposeAgendaAmendmentSchema,
  ProposeMotionSchema,
  PublishAgendaSchema,
  RejectQuestionSchema,
  RequestFloorSchema,
  SaveAgendaItemContextSchema,
  SaveAgendaItemSchema,
  SetCurrentAgendaItemSchema,
  UpdateAgendaSchema,
  UpdateMotionSchema,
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
/** The service checks the right to propose, because it can depend on the event. */
const proposer = requireNotBanned;
const EventParam = z.object({ eventId: z.string().min(1) });
const ItemParam = z.object({ id: z.string().min(1) });
const SpeakerParam = EventParam.extend({ id: z.string().min(1) });
const MotionParam = SpeakerParam;
const contextResponses = {
  200: json('The context of the item', AgendaItemContextSchema),
  ...errors,
};
const AmendmentParam = SpeakerParam;
const amendmentResponses = {
  200: json('The amendments to the provisional agenda', AgendaAmendmentListSchema),
  ...errors,
};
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

  // Also for whoever submitted the proposal of the item; the service checks that.
  router.openapi(
    defineRoute({
      method: 'put',
      path: '/items/{id}/context',
      tags,
      policy: requireNotBanned,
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

  // Also for whoever asked the question; the service checks whose it is.
  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{eventId}/speakers/{id}/covered',
      tags,
      policy: requireNotBanned,
      module: 'agenda',
      request: { params: SpeakerParam, body: body(CoverQuestionSchema) },
      responses,
    }),
    async (c) => {
      const { eventId, id } = c.req.valid('param');
      return c.json(
        await service.coverQuestion(eventId, id, c.req.valid('json'), currentUser(c)),
        200,
      );
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{eventId}/speakers/{id}/reject',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: SpeakerParam, body: body(RejectQuestionSchema) },
      responses,
    }),
    async (c) => {
      const { eventId, id } = c.req.valid('param');
      return c.json(
        await service.rejectQuestion(eventId, id, c.req.valid('json'), currentUser(c)),
        200,
      );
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

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{eventId}/motions',
      tags,
      policy: proposer,
      module: 'agenda',
      request: { params: EventParam, body: body(ProposeMotionSchema) },
      responses,
    }),
    async (c) =>
      c.json(
        await service.motions.propose(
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
      path: '/{eventId}/motions/{id}',
      tags,
      policy: chair,
      module: 'agenda',
      request: { params: MotionParam, body: body(UpdateMotionSchema) },
      responses,
    }),
    async (c) => {
      const { eventId, id } = c.req.valid('param');
      return c.json(
        await service.motions.update(eventId, id, c.req.valid('json'), currentUser(c)),
        200,
      );
    },
  );

  // Only for the person who made it; the chair dismisses one with the route above.
  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{eventId}/motions/{id}',
      tags,
      policy: proposer,
      module: 'agenda',
      request: { params: MotionParam },
      responses,
    }),
    async (c) => {
      const { eventId, id } = c.req.valid('param');
      return c.json(await service.motions.withdraw(eventId, id, currentUser(c)), 200);
    },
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

  for (const [method, isObjecting] of [
    ['put', true],
    ['delete', false],
  ] as const) {
    router.openapi(
      defineRoute({
        method,
        path: '/{eventId}/motions/{id}/objection',
        tags,
        policy: proposer,
        module: 'agenda',
        request: { params: MotionParam },
        responses,
      }),
      async (c) => {
        const { eventId, id } = c.req.valid('param');
        return c.json(await service.motions.object(eventId, id, isObjecting, currentUser(c)), 200);
      },
    );
  }

  return router;
}
