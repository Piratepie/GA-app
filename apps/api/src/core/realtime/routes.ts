import { ApiErrorSchema, isEntityDraft } from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import type { AppDeps, AppEnv } from '../../types.js';
import { notFound, unauthorized } from '../errors.js';
import { defineRoute, requireAuth, requireSessionPermission } from '../permissions/index.js';
import { realtimeChannels } from './hub.js';
import { createSseResponse } from './sse.js';

export function createRealtimeRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();

  const userSseRoute = defineRoute({
    method: 'get',
    path: '/user',
    tags: ['Realtime'],
    policy: requireAuth,
    responses: {
      200: {
        description: 'Per-user Server-Sent Events stream',
      },
      401: {
        description: 'Authentication required',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(userSseRoute, (c) => {
    const user = c.get('user');
    if (!user) {
      throw unauthorized();
    }
    return createSseResponse(c, deps.realtime, realtimeChannels.user(user.id));
  });

  const votingSessionSseRoute = defineRoute({
    method: 'get',
    path: '/voting-sessions/{id}',
    tags: ['Realtime'],
    policy: requireSessionPermission(),
    module: 'voting',
    request: { params: z.object({ id: z.string().min(1) }) },
    responses: {
      200: {
        description: 'Live seat status of one voting session, for its managers',
      },
      404: {
        description: 'Session not found',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(votingSessionSseRoute, async (c) => {
    const { id } = c.req.valid('param');
    if ((await deps.prisma.votingSession.count({ where: { id } })) === 0) {
      throw notFound('VOTING_SESSION_NOT_FOUND', 'Voting session not found');
    }
    return createSseResponse(c, deps.realtime, realtimeChannels.votingSession(id));
  });

  const topicSseRoute = defineRoute({
    method: 'get',
    path: '/topics/{id}',
    tags: ['Realtime'],
    policy: requireAuth,
    module: 'topics',
    request: { params: z.object({ id: z.string().min(1) }) },
    responses: {
      200: { description: 'New and changed questions, answers and live messages of one topic' },
      404: {
        description: 'Topic not found',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(topicSseRoute, async (c) => {
    const { id } = c.req.valid('param');
    const topic = await deps.prisma.topic.findUnique({
      where: { id },
      select: { publishedSince: true },
    });
    if (!topic || (isEntityDraft(topic) && !c.get('user')?.permissions.has('topics.manage'))) {
      throw notFound('TOPIC_NOT_FOUND', 'Topic not found');
    }
    return createSseResponse(c, deps.realtime, realtimeChannels.topic(id));
  });

  const agendaSseRoute = defineRoute({
    method: 'get',
    path: '/agenda/{eventId}',
    tags: ['Realtime'],
    policy: requireAuth,
    module: 'agenda',
    request: { params: z.object({ eventId: z.string().min(1) }) },
    responses: {
      200: {
        description: 'Says when the agenda, the speakers list or a vote of the event changed',
      },
      404: {
        description: 'Event not found',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(agendaSseRoute, async (c) => {
    const { eventId } = c.req.valid('param');
    if ((await deps.prisma.gaEvent.count({ where: { id: eventId } })) === 0) {
      throw notFound('EVENT_NOT_FOUND', 'Event not found');
    }
    return createSseResponse(c, deps.realtime, realtimeChannels.agenda(eventId));
  });

  const startingOrganisationSseRoute = defineRoute({
    method: 'get',
    path: '/starting-organisation/{eventId}',
    tags: ['Realtime'],
    policy: requireAuth,
    module: 'voting',
    request: { params: z.object({ eventId: z.string().min(1) }) },
    responses: {
      200: { description: 'Says when a starting country was picked for the event' },
      404: {
        description: 'Event not found',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(startingOrganisationSseRoute, async (c) => {
    const { eventId } = c.req.valid('param');
    if ((await deps.prisma.gaEvent.count({ where: { id: eventId } })) === 0) {
      throw notFound('EVENT_NOT_FOUND', 'Event not found');
    }
    return createSseResponse(c, deps.realtime, realtimeChannels.startingOrganisation(eventId));
  });

  return router;
}
