import {
  AddVotersSchema,
  ApiErrorSchema,
  CreateGuestCodeSchema,
  CreateVotingSessionSchema,
  EarlyEndResponseSchema,
  ExtendVotingSessionSchema,
  GuestCodeResponseSchema,
  GuestVotingSessionSchema,
  HolderCandidatesResponseSchema,
  ImmediateResultsSchema,
  ImportVotersFromSessionSchema,
  PendingVotesResponseSchema,
  PlanVotingSchema,
  QuorumResponseSchema,
  ReassignTicketSchema,
  RegisteredVotersSchema,
  ReplaceBallotsSchema,
  RollCallCheckInResponseSchema,
  RollCallCheckInSchema,
  RollCallQrTokenSchema,
  RollCallResultsSchema,
  SetPresenceSchema,
  StartVotingSessionSchema,
  SubmitGuestVoteSchema,
  SubmitVoteSchema,
  TicketHistoryResponseSchema,
  UpdateVotingSessionSchema,
  VoteReceiptSchema,
  VoterRollResponseSchema,
  VotingResultsSchema,
  VotingSessionSchema,
  VotingSessionsListResponseSchema,
  VotingTicketSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { getClientIp } from '../../core/client-ip.js';
import { badRequest, payloadTooLarge, unauthorized } from '../../core/errors.js';
import { xlsxResponse } from '../../core/http.js';
import { body, currentUser, errors, json, xlsx } from '../../core/openapi.js';
import {
  defineRoute,
  requireAuth,
  requireGuestCode,
  requirePermission,
  requireSessionPermission,
} from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { PlannedVotes } from './planned-opening.js';
import { VotingRepository } from './repository.js';
import { VotingResultsService } from './results-service.js';
import { VotingSessionsService } from './service.js';
import { VoteService } from './vote-service.js';
import { buildVoterRollTemplate, parseVoterRollFile } from './voter-roll.js';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

const IdParam = z.object({ id: z.string().min(1) });
const TicketParams = IdParam.extend({ ticketId: z.string().min(1) });
const GuestParams = z.object({ sessionId: z.string().min(1) });

const TAGS = ['Voting'];

const importBodyLimit = bodyLimit({
  maxSize: MAX_IMPORT_BYTES,
  onError: () => {
    throw payloadTooLarge('FILE_TOO_LARGE', 'A voter roll file can be at most 5 MB');
  },
});

function createServices(deps: AppDeps) {
  const repo = new VotingRepository(deps.prisma);
  const sessions = new VotingSessionsService(repo, deps);
  return {
    sessions,
    planned: new PlannedVotes(repo, sessions, deps),
    votes: new VoteService(repo, sessions),
    results: new VotingResultsService(repo, sessions, deps.badges),
  };
}

export function createVotingRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const { sessions, planned, votes, results } = createServices(deps);

  // --- Sessions --------------------------------------------------------------------------------

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags: TAGS,
      policy: requireAuth,
      module: 'voting',
      responses: {
        200: json(
          'Visible sessions, newest first (?archived=true, ?eventId=)',
          VotingSessionsListResponseSchema,
        ),
      },
    }),
    async (c) => {
      const eventId = c.req.query('eventId');
      const list = await sessions.list(currentUser(c), {
        archived: c.req.query('archived') === 'true',
        ...(eventId ? { eventId } : {}),
      });
      return c.json({ sessions: list }, 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/my-pending',
      tags: TAGS,
      policy: requireAuth,
      module: 'voting',
      responses: {
        200: json('Open votes the current user still has to cast', PendingVotesResponseSchema),
      },
    }),
    async (c) => c.json(await votes.pending(currentUser(c).id), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags: TAGS,
      policy: requirePermission('voting.create'),
      module: 'voting',
      request: { body: body(CreateVotingSessionSchema) },
      responses: { 201: json('Created session', VotingSessionSchema), ...errors },
    }),
    async (c) => c.json(await sessions.create(c.req.valid('json'), currentUser(c)), 201),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}',
      tags: TAGS,
      policy: requireAuth,
      module: 'voting',
      request: { params: IdParam },
      responses: { 200: json('Session with ballots and seats', VotingSessionSchema), ...errors },
    }),
    async (c) => c.json(await sessions.getDetail(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}',
      tags: TAGS,
      policy: requireSessionPermission('voting.setup'),
      module: 'voting',
      request: { params: IdParam, body: body(UpdateVotingSessionSchema) },
      responses: { 200: json('Updated session', VotingSessionSchema), ...errors },
    }),
    async (c) =>
      c.json(
        await sessions.update(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags: TAGS,
      policy: requirePermission('voting.delete'),
      module: 'voting',
      request: { params: IdParam },
      responses: { 204: { description: 'Deleted' }, ...errors },
    }),
    async (c) => {
      await sessions.delete(c.req.valid('param').id);
      return c.body(null, 204);
    },
  );

  for (const action of ['archive', 'unarchive'] as const) {
    router.openapi(
      defineRoute({
        method: 'post',
        path: `/{id}/${action}`,
        tags: TAGS,
        policy: requireSessionPermission('voting.setup'),
        module: 'voting',
        request: { params: IdParam },
        responses: { 200: json('Updated session', VotingSessionSchema), ...errors },
      }),
      async (c) =>
        c.json(
          await sessions.setArchived(c.req.param('id'), action === 'archive', currentUser(c)),
          200,
        ),
    );
  }

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/duplicate',
      tags: TAGS,
      policy: requireSessionPermission('voting.setup'),
      module: 'voting',
      request: { params: IdParam },
      responses: { 201: json('New draft with the same setup', VotingSessionSchema), ...errors },
    }),
    async (c) => c.json(await sessions.duplicate(c.req.valid('param').id, currentUser(c)), 201),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}/ballots',
      tags: TAGS,
      policy: requireSessionPermission('voting.setup'),
      module: 'voting',
      request: { params: IdParam, body: body(ReplaceBallotsSchema) },
      responses: { 200: json('Session with the new ballots', VotingSessionSchema), ...errors },
    }),
    async (c) =>
      c.json(
        await sessions.replaceBallots(
          c.req.valid('param').id,
          c.req.valid('json').ballots,
          currentUser(c),
        ),
        200,
      ),
  );

  // --- Voter roll ------------------------------------------------------------------------------

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/voters',
      tags: TAGS,
      policy: requireSessionPermission(),
      module: 'voting',
      request: { params: IdParam },
      responses: { 200: json('Voter roll', VoterRollResponseSchema), ...errors },
    }),
    async (c) => c.json(await sessions.getRoll(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/voters',
      tags: TAGS,
      policy: requireSessionPermission('voting.setup'),
      module: 'voting',
      request: { params: IdParam, body: body(AddVotersSchema) },
      responses: { 201: json('Voter roll with the new seats', VoterRollResponseSchema), ...errors },
    }),
    async (c) =>
      c.json(
        await sessions.addVoters(
          c.req.valid('param').id,
          c.req.valid('json').voters,
          currentUser(c),
        ),
        201,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/voters/template',
      tags: TAGS,
      policy: requireSessionPermission('voting.setup'),
      module: 'voting',
      request: { params: IdParam },
      responses: xlsx,
    }),
    async () => xlsxResponse(await buildVoterRollTemplate(), 'voter-roll-template.xlsx'),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/voters/export',
      tags: TAGS,
      // With e-mail and IP addresses, so running a vote or checking people in is not enough
      policy: requireSessionPermission('voting.setup', 'voting.view'),
      module: 'voting',
      request: { params: IdParam },
      responses: xlsx,
    }),
    async (c) => {
      const { file, name } = await results.exportVoters(c.req.valid('param').id);
      return xlsxResponse(file, name);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/voters/import',
      tags: TAGS,
      policy: requireSessionPermission('voting.setup'),
      module: 'voting',
      middleware: [importBodyLimit],
      request: { params: IdParam },
      responses: {
        201: json('Voter roll after importing the "file" field', VoterRollResponseSchema),
        413: json('File too large', ApiErrorSchema),
        ...errors,
      },
    }),
    async (c) => {
      const { file } = await c.req.parseBody();
      if (!(file instanceof File)) {
        throw badRequest('FILE_REQUIRED', 'Multipart form field "file" is required');
      }
      const voters = await parseVoterRollFile(Buffer.from(await file.arrayBuffer()), file.name);
      return c.json(await sessions.addVoters(c.req.valid('param').id, voters, currentUser(c)), 201);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/voters/import-from-session',
      tags: TAGS,
      policy: requireSessionPermission('voting.setup'),
      module: 'voting',
      request: { params: IdParam, body: body(ImportVotersFromSessionSchema) },
      responses: { 201: json('Voter roll after copying', VoterRollResponseSchema), ...errors },
    }),
    async (c) =>
      c.json(
        await sessions.importFromSession(
          c.req.valid('param').id,
          c.req.valid('json').sourceSessionId,
          currentUser(c),
        ),
        201,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/voters/from-weights',
      tags: TAGS,
      policy: requireSessionPermission('voting.setup'),
      module: 'voting',
      request: { params: IdParam },
      responses: {
        200: json('Voter roll with the published voting weights', VoterRollResponseSchema),
        ...errors,
      },
    }),
    async (c) =>
      c.json(await sessions.fillFromWeights(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}/voters/{ticketId}',
      tags: TAGS,
      policy: requireSessionPermission('voting.setup'),
      module: 'voting',
      request: { params: TicketParams },
      responses: { 200: json('Voter roll without the seat', VoterRollResponseSchema), ...errors },
    }),
    async (c) => {
      const { id, ticketId } = c.req.valid('param');
      return c.json(await sessions.removeVoter(id, ticketId, currentUser(c)), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/holder-candidates',
      tags: TAGS,
      policy: requireSessionPermission('voting.setup', 'voting.seats'),
      module: 'voting',
      request: { params: IdParam },
      responses: {
        200: json('Members matching ?q= who can hold a seat', HolderCandidatesResponseSchema),
        ...errors,
      },
    }),
    async (c) =>
      c.json({ users: await sessions.findHolderCandidates(c.req.query('q') ?? '') }, 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/registered-voters',
      tags: TAGS,
      policy: requireSessionPermission('voting.seats'),
      module: 'voting',
      request: { params: IdParam },
      responses: {
        200: json('What the registered delegates and proxies would change', RegisteredVotersSchema),
        ...errors,
      },
    }),
    async (c) => c.json(await sessions.registeredVoters(c.req.valid('param').id), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/registered-voters',
      tags: TAGS,
      policy: requireSessionPermission('voting.seats'),
      module: 'voting',
      request: { params: IdParam },
      responses: {
        200: json('What is left after giving them their seats', RegisteredVotersSchema),
        ...errors,
      },
    }),
    async (c) =>
      c.json(await sessions.assignRegisteredVoters(c.req.valid('param').id, currentUser(c)), 200),
  );

  // --- Running a session -----------------------------------------------------------------------

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/start',
      tags: TAGS,
      policy: requireSessionPermission('voting.run'),
      module: 'voting',
      request: { params: IdParam, body: body(StartVotingSessionSchema) },
      responses: { 200: json('Voting is open', VotingSessionSchema), ...errors },
    }),
    async (c) =>
      c.json(
        await sessions.start(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}/plan',
      tags: TAGS,
      policy: requireSessionPermission('voting.run'),
      module: 'voting',
      request: { params: IdParam, body: body(PlanVotingSchema) },
      responses: {
        200: json('Voting opens and closes by itself at these moments', VotingSessionSchema),
        ...errors,
      },
    }),
    async (c) =>
      c.json(await planned.plan(c.req.valid('param').id, c.req.valid('json'), currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}/plan',
      tags: TAGS,
      policy: requireSessionPermission('voting.run'),
      module: 'voting',
      request: { params: IdParam },
      responses: { 200: json('Somebody has to open it by hand', VotingSessionSchema), ...errors },
    }),
    async (c) => c.json(await planned.cancel(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/extend',
      tags: TAGS,
      policy: requireSessionPermission('voting.run'),
      module: 'voting',
      request: { params: IdParam, body: body(ExtendVotingSessionSchema) },
      responses: { 200: json('Session with the new end', VotingSessionSchema), ...errors },
    }),
    async (c) =>
      c.json(
        await sessions.extend(c.req.valid('param').id, c.req.valid('json').endsAt, currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/stop',
      tags: TAGS,
      policy: requireSessionPermission('voting.run'),
      module: 'voting',
      request: { params: IdParam },
      responses: { 200: json('Voting is closed', VotingSessionSchema), ...errors },
    }),
    async (c) => c.json(await sessions.stop(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/check-early-end',
      tags: TAGS,
      policy: requireSessionPermission('voting.run'),
      module: 'voting',
      request: { params: IdParam },
      responses: {
        200: json('Closed when everybody voted, otherwise unchanged', EarlyEndResponseSchema),
        ...errors,
      },
    }),
    async (c) => c.json(await sessions.checkEarlyEnd(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/vote',
      tags: TAGS,
      // Deliberately not requireNotBanned: a ban never takes away a statutory vote.
      policy: requireAuth,
      module: 'voting',
      request: { params: IdParam, body: body(SubmitVoteSchema) },
      responses: { 200: json('Receipt without the choices', VoteReceiptSchema), ...errors },
    }),
    async (c) =>
      c.json(
        await votes.submit({
          ...c.req.valid('json'),
          sessionId: c.req.valid('param').id,
          holderUserId: currentUser(c).id,
          ipAddress: getClientIp(c),
          userAgent: c.req.header('user-agent') ?? null,
        }),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/tickets/{ticketId}/reassign',
      tags: TAGS,
      policy: requireSessionPermission('voting.seats'),
      module: 'voting',
      request: { params: TicketParams, body: body(ReassignTicketSchema) },
      responses: { 200: json('Seat with its new holder', VotingTicketSchema), ...errors },
    }),
    async (c) => {
      const { id, ticketId } = c.req.valid('param');
      return c.json(
        await sessions.reassign(id, ticketId, c.req.valid('json'), currentUser(c)),
        200,
      );
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/tickets/{ticketId}/history',
      tags: TAGS,
      policy: requireSessionPermission(),
      module: 'voting',
      request: { params: TicketParams },
      responses: {
        200: json('Holder changes, oldest first', TicketHistoryResponseSchema),
        ...errors,
      },
    }),
    async (c) => {
      const { id, ticketId } = c.req.valid('param');
      return c.json(await sessions.ticketHistory(id, ticketId), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/tickets/{ticketId}/guest-code',
      tags: TAGS,
      policy: requireSessionPermission('voting.seats'),
      module: 'voting',
      request: { params: TicketParams, body: body(CreateGuestCodeSchema) },
      responses: {
        201: json('One-time code, shown only once; replaces the old one', GuestCodeResponseSchema),
        ...errors,
      },
    }),
    async (c) => {
      const { id, ticketId } = c.req.valid('param');
      c.header('Cache-Control', 'no-store');
      return c.json(await sessions.createGuestCode(id, ticketId, c.req.valid('json')), 201);
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/quorum',
      tags: TAGS,
      policy: requireSessionPermission(),
      module: 'voting',
      request: { params: IdParam },
      responses: { 200: json('Who is present now', QuorumResponseSchema), ...errors },
    }),
    async (c) => c.json({ quorum: await results.getQuorum(c.req.valid('param').id) }, 200),
  );

  // --- Results ---------------------------------------------------------------------------------

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/results',
      tags: TAGS,
      policy: requireAuth,
      module: 'voting',
      request: { params: IdParam },
      responses: {
        200: json('Results; managers can preview them once voting ended', VotingResultsSchema),
        ...errors,
      },
    }),
    async (c) => c.json(await results.getResults(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/results/export',
      tags: TAGS,
      policy: requireAuth,
      module: 'voting',
      request: { params: IdParam },
      responses: xlsx,
    }),
    async (c) => {
      const { file, name } = await results.exportResults(c.req.valid('param').id, currentUser(c));
      return xlsxResponse(file, name);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/publish-results',
      tags: TAGS,
      policy: requireSessionPermission('voting.publish'),
      module: 'voting',
      request: { params: IdParam },
      responses: { 200: json('Published session', VotingSessionSchema), ...errors },
    }),
    async (c) => c.json(await results.publish(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/immediate-results',
      tags: TAGS,
      policy: requireSessionPermission('voting.run'),
      module: 'voting',
      request: { params: IdParam, body: body(ImmediateResultsSchema) },
      responses: { 200: json('Saved counts', VotingResultsSchema), ...errors },
    }),
    async (c) =>
      c.json(
        await results.saveImmediate(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  // --- Roll call -------------------------------------------------------------------------------

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/roll-call/qr-token',
      tags: TAGS,
      policy: requireSessionPermission('voting.checkin'),
      module: 'voting',
      request: { params: IdParam },
      responses: {
        200: json('QR code and number for the screen in the room', RollCallQrTokenSchema),
        ...errors,
      },
    }),
    async (c) => {
      c.header('Cache-Control', 'no-store');
      return c.json(await results.qrToken(c.req.valid('param').id), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/roll-call/check-in',
      tags: TAGS,
      policy: requireAuth,
      module: 'voting',
      request: { params: IdParam, body: body(RollCallCheckInSchema) },
      responses: { 200: json('Checked in', RollCallCheckInResponseSchema), ...errors },
    }),
    async (c) =>
      c.json(
        await results.checkIn(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}/tickets/{ticketId}/presence',
      tags: TAGS,
      policy: requireSessionPermission('voting.checkin'),
      module: 'voting',
      request: { params: TicketParams, body: body(SetPresenceSchema) },
      responses: { 200: json('Updated seat', VotingTicketSchema), ...errors },
    }),
    async (c) => {
      const { id, ticketId } = c.req.valid('param');
      return c.json(
        await results.setPresence(id, ticketId, c.req.valid('json').present, currentUser(c)),
        200,
      );
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/roll-call/results',
      tags: TAGS,
      policy: requireSessionPermission('voting.checkin', 'voting.publish'),
      module: 'voting',
      request: { params: IdParam, body: body(RollCallResultsSchema) },
      responses: { 200: json('Saved attendance', VotingResultsSchema), ...errors },
    }),
    async (c) =>
      c.json(
        await results.saveRollCall(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  return router;
}

/** Voting with a one-time code, without an ESN account. Mounted at /api/v1/vote. */
export function createGuestVoteRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const { votes } = createServices(deps);

  const guestTicketId = (c: Context<AppEnv>): string => {
    const ticketId = c.get('guestTicketId');
    if (!ticketId) throw unauthorized('INVALID_GUEST_CODE', 'Invalid guest voting code');
    return ticketId;
  };
  const guestErrors = {
    ...errors,
    401: json('Invalid code', ApiErrorSchema),
    429: json('Too many invalid codes', ApiErrorSchema),
  };

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/guest/{sessionId}',
      tags: TAGS,
      policy: requireGuestCode,
      module: 'voting',
      request: { params: GuestParams },
      responses: { 200: json('Ballots for this seat', GuestVotingSessionSchema), ...guestErrors },
    }),
    async (c) => {
      c.header('Cache-Control', 'no-store');
      return c.json(await votes.guestView(c.req.valid('param').sessionId, guestTicketId(c)), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/guest/{sessionId}',
      tags: TAGS,
      policy: requireGuestCode,
      module: 'voting',
      request: { params: GuestParams, body: body(SubmitGuestVoteSchema) },
      responses: { 200: json('Receipt without the choices', VoteReceiptSchema), ...guestErrors },
    }),
    async (c) => {
      const { idempotencyKey, choices } = c.req.valid('json');
      const receipt = await votes.submit({
        sessionId: c.req.valid('param').sessionId,
        ticketId: guestTicketId(c),
        holderUserId: null,
        idempotencyKey,
        choices,
        ipAddress: getClientIp(c),
        userAgent: c.req.header('user-agent') ?? null,
      });
      return c.json(receipt, 200);
    },
  );

  return router;
}
