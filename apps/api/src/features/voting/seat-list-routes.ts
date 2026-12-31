import {
  AddVotersSchema,
  ApiErrorSchema,
  CopySeatsSchema,
  HolderCandidatesResponseSchema,
  ReassignTicketSchema,
  RegisteredVotersSchema,
  SeatListSchema,
  TicketHistoryResponseSchema,
  VotingTicketSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { bodyLimit } from 'hono/body-limit';
import { badRequest, payloadTooLarge } from '../../core/errors.js';
import { xlsxResponse } from '../../core/http.js';
import { body, currentUser, errors, json, xlsx } from '../../core/openapi.js';
import { defineRoute, requirePermission } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { VotingNews } from './news.js';
import { VotingRepository } from './repository.js';
import { SeatListService } from './seat-list-service.js';
import { buildVoterRollTemplate, parseVoterRollFile } from './voter-roll.js';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

const ListParams = z.object({
  listId: z.string().min(1).describe('An event, or a vote without an event'),
});
const SeatParams = ListParams.extend({ seatId: z.string().min(1) });

const manage = requirePermission('voting.manage');
const check = requirePermission('voting.view');
const common = { tags: ['Voting'], module: 'voting' as const };
const list = (description: string) => json(description, SeatListSchema);

const importBodyLimit = bodyLimit({
  maxSize: MAX_IMPORT_BYTES,
  onError: () => {
    throw payloadTooLarge('FILE_TOO_LARGE', 'A voter roll file can be at most 5 MB');
  },
});

/** Who may vote, once for all votes of an event. Mounted at /api/v1/seat-lists. */
export function createSeatListRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const repo = new VotingRepository(deps.prisma);
  const seats = new SeatListService(repo, new VotingNews(repo, deps));

  // Before the routes with an id, which would match these too
  router.openapi(
    defineRoute({
      ...common,
      method: 'get',
      path: '/template',
      policy: manage,
      responses: xlsx,
    }),
    async () => xlsxResponse(await buildVoterRollTemplate(), 'voter-roll-template.xlsx'),
  );

  router.openapi(
    defineRoute({
      ...common,
      method: 'get',
      path: '/holder-candidates',
      policy: manage,
      responses: {
        200: json('Members matching ?q= who can hold a seat', HolderCandidatesResponseSchema),
        ...errors,
      },
    }),
    async (c) => c.json({ users: await seats.findHolderCandidates(c.req.query('q') ?? '') }, 200),
  );

  router.openapi(
    defineRoute({
      ...common,
      method: 'get',
      path: '/{listId}',
      policy: check,
      request: { params: ListParams },
      responses: { 200: list('Everybody who may vote'), ...errors },
    }),
    async (c) => c.json(await seats.get(c.req.valid('param').listId, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      ...common,
      method: 'get',
      path: '/{listId}/export',
      policy: check,
      request: { params: ListParams },
      responses: xlsx,
    }),
    async (c) => {
      const { file, name } = await seats.export(c.req.valid('param').listId);
      return xlsxResponse(file, name);
    },
  );

  router.openapi(
    defineRoute({
      ...common,
      method: 'post',
      path: '/{listId}/seats',
      policy: manage,
      request: { params: ListParams, body: body(AddVotersSchema) },
      responses: { 201: list('The list with the new seats'), ...errors },
    }),
    async (c) =>
      c.json(
        await seats.add(c.req.valid('param').listId, c.req.valid('json').voters, currentUser(c)),
        201,
      ),
  );

  router.openapi(
    defineRoute({
      ...common,
      method: 'post',
      path: '/{listId}/import',
      policy: manage,
      middleware: [importBodyLimit],
      request: { params: ListParams },
      responses: {
        201: list('The list after importing the "file" field'),
        413: json('File too large', ApiErrorSchema),
        ...errors,
      },
    }),
    async (c) => {
      const { file } = await c.req.parseBody();
      if (!(file instanceof File)) {
        throw badRequest('FILE_REQUIRED', 'Multipart form field "file" is required');
      }
      const roll = await parseVoterRollFile(Buffer.from(await file.arrayBuffer()), file.name);
      return c.json(await seats.import(c.req.valid('param').listId, roll, currentUser(c)), 201);
    },
  );

  router.openapi(
    defineRoute({
      ...common,
      method: 'post',
      path: '/{listId}/copy',
      policy: manage,
      request: { params: ListParams, body: body(CopySeatsSchema) },
      responses: { 201: list('The list with the seats of another event or vote'), ...errors },
    }),
    async (c) =>
      c.json(
        await seats.copyFrom(
          c.req.valid('param').listId,
          c.req.valid('json').fromListId,
          currentUser(c),
        ),
        201,
      ),
  );

  router.openapi(
    defineRoute({
      ...common,
      method: 'post',
      path: '/{listId}/from-organisations',
      policy: manage,
      request: { params: ListParams },
      responses: { 200: list('The list with the National Organisations'), ...errors },
    }),
    async (c) =>
      c.json(await seats.fillFromOrganisations(c.req.valid('param').listId, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      ...common,
      method: 'delete',
      path: '/{listId}/seats/{seatId}',
      policy: manage,
      request: { params: SeatParams },
      responses: { 200: list('The list without the seat'), ...errors },
    }),
    async (c) => {
      const { listId, seatId } = c.req.valid('param');
      return c.json(await seats.remove(listId, seatId, currentUser(c)), 200);
    },
  );

  router.openapi(
    defineRoute({
      ...common,
      method: 'put',
      path: '/{listId}/seats/{seatId}/holder',
      policy: manage,
      request: { params: SeatParams, body: body(ReassignTicketSchema) },
      responses: { 200: json('Seat with its new holder', VotingTicketSchema), ...errors },
    }),
    async (c) => {
      const { listId, seatId } = c.req.valid('param');
      return c.json(await seats.reassign(listId, seatId, c.req.valid('json'), currentUser(c)), 200);
    },
  );

  router.openapi(
    defineRoute({
      ...common,
      method: 'get',
      path: '/{listId}/seats/{seatId}/history',
      policy: check,
      request: { params: SeatParams },
      responses: {
        200: json('Holder changes, oldest first', TicketHistoryResponseSchema),
        ...errors,
      },
    }),
    async (c) => {
      const { listId, seatId } = c.req.valid('param');
      return c.json(await seats.history(listId, seatId), 200);
    },
  );

  router.openapi(
    defineRoute({
      ...common,
      method: 'get',
      path: '/{listId}/registered-voters',
      policy: check,
      request: { params: ListParams },
      responses: {
        200: json('What the registered delegates and proxies would change', RegisteredVotersSchema),
        ...errors,
      },
    }),
    async (c) => c.json(await seats.registeredVoters(c.req.valid('param').listId), 200),
  );

  router.openapi(
    defineRoute({
      ...common,
      method: 'post',
      path: '/{listId}/registered-voters',
      policy: manage,
      request: { params: ListParams },
      responses: {
        200: json('What is left after giving them their seats', RegisteredVotersSchema),
        ...errors,
      },
    }),
    async (c) =>
      c.json(await seats.assignRegisteredVoters(c.req.valid('param').listId, currentUser(c)), 200),
  );

  return router;
}
