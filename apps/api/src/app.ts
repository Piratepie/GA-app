import fs from 'node:fs';
import path from 'node:path';
import { HealthResponseSchema, REHEARSAL_PATH } from '@ga-app/shared';
import { serveStatic } from '@hono/node-server/serve-static';
import { OpenAPIHono } from '@hono/zod-openapi';
import { cors } from 'hono/cors';
import { z } from 'zod';
import { activityMiddleware } from './core/activity/index.js';
import { createAuthRoutes } from './core/auth/routes.js';
import { handleAppError } from './core/errors.js';
import { requestLoggerMiddleware } from './core/logger.js';
import { defineRoute, publicRoute, sessionLoaderMiddleware } from './core/permissions/index.js';
import { createRealtimeRoutes } from './core/realtime/routes.js';
import {
  CONTENT_SECURITY_POLICY,
  rejectForeignOrigin,
  webCacheHeaders,
} from './core/web-security.js';
import { assertSafeProductionConfig } from './env.js';
import { createActivityRoutes } from './features/activity/routes.js';
import { createAgendaRoutes } from './features/agenda/routes.js';
import { createBadgesRoutes, createUserBadgesRoutes } from './features/badges/routes.js';
import { createCalendarRoutes } from './features/calendar/routes.js';
import { createCategoriesRoutes } from './features/categories/routes.js';
import { createConfigurationsRoutes } from './features/configurations/routes.js';
import {
  createCommunicationsRoutes,
  createUsefulLinksRoutes,
} from './features/dashboard/routes.js';
import { createDecisionsRoutes } from './features/decisions/routes.js';
import { createDelegationsRoutes } from './features/delegations/routes.js';
import { createEventsRoutes } from './features/events/routes.js';
import { createLegalRoutes } from './features/legal/routes.js';
import { createMediaRoutes } from './features/media/routes.js';
import { createMinutesRoutes } from './features/minutes/routes.js';
import { createNationalOrganisationsRoutes } from './features/national-organisations/routes.js';
import { createNotificationsRoutes } from './features/notifications/routes.js';
import { createOpportunitiesRoutes } from './features/opportunities/routes.js';
import { createProposalsRoutes } from './features/proposals/routes.js';
import { createRegionsRoutes } from './features/regions/routes.js';
import { createRolesRoutes } from './features/roles/routes.js';
import { createStartingOrganisationRoutes } from './features/starting-organisation/routes.js';
import { createStatisticsRoutes } from './features/statistics/routes.js';
import { createDraftsRoutes, createTopicsRoutes } from './features/topics/routes.js';
import { createUsersRoutes } from './features/users/routes.js';
import { listVoteDecisions } from './features/voting/decisions.js';
import { createGuestVoteRoutes, createVotingRoutes } from './features/voting/routes.js';
import { listVoteRecords } from './features/voting/vote-records.js';
import { createVotingWeightsRoutes } from './features/voting-weights/routes.js';
import { createRehearsalRoutes, mayJoinRehearsal } from './rehearsal/routes.js';
import type { AppDeps, AppEnv } from './types.js';

export function createApp(deps: AppDeps) {
  assertSafeProductionConfig(deps.env);

  const app = new OpenAPIHono<AppEnv>({
    defaultHook: (result, c) => {
      if (!result.success) {
        return c.json(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Request validation failed',
              details: z.flattenError(result.error),
            },
          },
          400,
        );
      }
      return undefined;
    },
  });

  // Inject dependency container onto context
  app.use('*', async (c, next) => {
    c.set('deps', deps);
    await next();
  });

  // Global request logger (never logs bodies/cookies)
  app.use('*', requestLoggerMiddleware(deps.logger));

  // Security headers
  app.use('*', async (c, next) => {
    await next();
    c.header('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  });

  // Strict CORS restricted to APP_ORIGIN
  app.use(
    '/api/*',
    cors({
      origin: deps.env.APP_ORIGIN,
      credentials: true,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'X-Guest-Code', 'X-Idempotency-Key'],
    }),
  );

  // The session cookie also travels along from other sites under the same domain (*.esn.org)
  app.use('/api/*', rejectForeignOrigin(deps.env.APP_ORIGIN));

  // Live DB session loader on API routes only (skip static assets and /health)
  const loadSession = sessionLoaderMiddleware(deps.prisma, deps.env);
  app.use('/api/*', loadSession);
  if (deps.rehearsal) {
    app.use(`${REHEARSAL_PATH}/api/*`, loadSession);
  }

  // Writes down who changes what; needs the user from the line above
  app.use('/api/*', activityMiddleware(deps));

  // Root health probe
  const healthRoute = defineRoute({
    method: 'get',
    path: '/health',
    tags: ['System'],
    policy: publicRoute,
    responses: {
      200: {
        description: 'Service healthy and database reachable',
        content: { 'application/json': { schema: HealthResponseSchema } },
      },
      503: {
        description: 'Database unreachable',
        content: { 'application/json': { schema: HealthResponseSchema } },
      },
    },
  });

  app.openapi(healthRoute, async (c) => {
    try {
      await deps.prisma.$queryRaw`SELECT 1`;
      return c.json(
        {
          status: 'ok' as const,
          db: 'ok' as const,
          timestamp: new Date().toISOString(),
        },
        200,
      );
    } catch {
      return c.json(
        {
          status: 'error' as const,
          db: 'unreachable' as const,
          timestamp: new Date().toISOString(),
        },
        503,
      );
    }
  });

  // Mount versioned API routes (chained for end-to-end Hono RPC types)
  const mounted = app
    .route('/api/v1/auth', createAuthRoutes(deps))
    .route('/api/v1/sse', createRealtimeRoutes(deps))
    .route('/api/v1/configurations', createConfigurationsRoutes(deps))
    .route('/api/v1/categories', createCategoriesRoutes(deps))
    .route('/api/v1/events', createEventsRoutes(deps))
    .route('/api/v1/media', createMediaRoutes(deps))
    .route('/api/v1/national-organisations', createNationalOrganisationsRoutes(deps))
    .route('/api/v1/regions', createRegionsRoutes(deps))
    .route('/api/v1/starting-organisation', createStartingOrganisationRoutes(deps))
    .route('/api/v1/agenda', createAgendaRoutes(deps))
    .route(
      '/api/v1/minutes',
      createMinutesRoutes(deps, (eventId) => listVoteRecords(deps.prisma, eventId)),
    )
    .route('/api/v1/delegations', createDelegationsRoutes(deps))
    .route('/api/v1/proposals', createProposalsRoutes(deps))
    .route('/api/v1/notifications', createNotificationsRoutes(deps))
    .route(
      '/api/v1/decisions',
      createDecisionsRoutes(deps, () => listVoteDecisions(deps.prisma)),
    )
    .route('/api/v1/topics', createTopicsRoutes(deps))
    .route('/api/v1/drafts', createDraftsRoutes(deps))
    .route('/api/v1/opportunities', createOpportunitiesRoutes(deps))
    .route('/api/v1/voting-sessions', createVotingRoutes(deps))
    .route('/api/v1/voting-weights', createVotingWeightsRoutes(deps))
    .route('/api/v1/vote', createGuestVoteRoutes(deps))
    .route('/api/v1/communications', createCommunicationsRoutes(deps))
    .route('/api/v1/calendar', createCalendarRoutes(deps))
    .route('/api/v1/useful-links', createUsefulLinksRoutes(deps))
    .route('/api/v1/legal-documents', createLegalRoutes(deps))
    .route('/api/v1/users', createUsersRoutes(deps))
    .route('/api/v1/users', createUserBadgesRoutes(deps))
    .route('/api/v1/badges', createBadgesRoutes(deps))
    .route('/api/v1/permission-roles', createRolesRoutes(deps))
    .route('/api/v1/statistics', createStatisticsRoutes(deps))
    .route('/api/v1/activity', createActivityRoutes(deps));

  if (deps.rehearsal) {
    const { rehearsal } = deps;
    mounted.route('/api/v1/rehearsal', createRehearsalRoutes(rehearsal));
    // The practice GA is a second app behind this one, so every request needs a real sign-in too
    mounted.all(`${REHEARSAL_PATH}/api/*`, mayJoinRehearsal, (c) =>
      rehearsal.handle(c.req.raw, c.env),
    );
  }

  // OpenAPI 3.1 document endpoint (explicitly publicRoute)
  const openApiRoute = defineRoute({
    method: 'get',
    path: '/api/v1/openapi.json',
    tags: ['System'],
    policy: publicRoute,
    responses: {
      200: { description: 'OpenAPI 3.1 specification document' },
    },
  });

  let openApiDoc: ReturnType<typeof mounted.getOpenAPI31Document> | null = null;
  mounted.openapi(openApiRoute, (c) => {
    openApiDoc ??= mounted.getOpenAPI31Document({
      openapi: '3.1.0',
      info: {
        title: 'GA app API',
        version: '1.0.0',
      },
    });
    return c.json(openApiDoc, 200);
  });

  // Error & 404 handlers
  mounted.onError((err, c) => handleAppError(err, c, deps.logger));

  mounted.notFound((c) => {
    return c.json(
      {
        error: {
          code: 'NOT_FOUND',
          message: `Route ${c.req.method} ${c.req.path} not found`,
        },
      },
      404,
    );
  });

  // Optional static SPA hosting in production (single-container deployment)
  if (deps.env.STATIC_WEB_DIR) {
    const staticRoot = path.resolve(deps.env.STATIC_WEB_DIR);
    if (fs.existsSync(staticRoot)) {
      const indexPath = path.join(staticRoot, 'index.html');
      const indexHtml = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf8') : null;
      mounted.use('/*', webCacheHeaders, serveStatic({ root: staticRoot }));
      mounted.get('*', (c) => {
        if (c.req.path === '/api' || c.req.path.startsWith('/api/')) {
          return c.json({ error: { code: 'NOT_FOUND', message: 'API route not found' } }, 404);
        }
        if (indexHtml !== null) {
          return c.html(indexHtml);
        }
        return c.json({ error: { code: 'NOT_FOUND', message: 'Not found' } }, 404);
      });
    }
  }

  return { app: mounted };
}

export type AppType = ReturnType<typeof createApp>['app'];
