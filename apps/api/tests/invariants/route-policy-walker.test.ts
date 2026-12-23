import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { ActivityLog } from '../../src/core/activity/index.js';
import { ACTIVITY_RULES, NOT_LOGGED } from '../../src/core/activity/rules.js';
import { CasProvider } from '../../src/core/auth/cas-provider.js';
import { DevProvider } from '../../src/core/auth/dev-provider.js';
import { createOAuthProvider } from '../../src/core/auth/oauth-provider.js';
import { BadgeAwarder } from '../../src/core/badges/awarder.js';
import { InMemoryJobQueue } from '../../src/core/jobs/queue.js';
import { createLogger } from '../../src/core/logger.js';
import { MailService } from '../../src/core/mail/service.js';
import { InMemoryMailTransport } from '../../src/core/mail/transport.js';
import { Notifier } from '../../src/core/notifications/notifier.js';
import { inspectAppRoutePolicies } from '../../src/core/permissions/policies.js';
import { PushSender } from '../../src/core/push/sender.js';
import { RealtimeHub } from '../../src/core/realtime/hub.js';
import { StatisticsRecorder } from '../../src/core/statistics/recorder.js';
import { LocalStorageAdapter } from '../../src/core/storage/local-adapter.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import type { RehearsalControls } from '../../src/rehearsal/controls.js';
import type { AppDeps } from '../../src/types.js';
import { makeTestEnv } from '../setup/test-app.js';

function makeMockDeps(overrides: Partial<Record<string, string>> = {}): AppDeps {
  const env = makeTestEnv(overrides);
  const logger = createLogger('silent');
  const prisma = {} as unknown as PrismaClient;
  const mail = new MailService(prisma, new InMemoryMailTransport(), env, logger);
  const realtime = new RealtimeHub();
  const push = new PushSender(prisma, env, logger);
  return {
    env,
    logger,
    prisma,
    storage: new LocalStorageAdapter('/tmp/ga-app-walker'),
    mail,
    realtime,
    notifier: new Notifier(prisma, realtime, push, logger),
    push,
    jobs: new InMemoryJobQueue(),
    casProvider: new CasProvider({ casUrl: env.CAS_URL, validatePath: env.CAS_VALIDATE_PATH }),
    oauthProvider: createOAuthProvider(env),
    devProvider: env.NODE_ENV === 'production' ? null : new DevProvider(env),
    badges: new BadgeAwarder(prisma, logger),
    statistics: new StatisticsRecorder(prisma, env.STATS_HMAC_SECRET, logger),
    rehearsal: {} as RehearsalControls,
    activity: new ActivityLog(prisma, logger),
  };
}

describe('INVARIANT #1: Route-Policy Walker', () => {
  it('verifies 100% of API and /health routes in dev mode declare an explicit permission policy', () => {
    const { app } = createApp(makeMockDeps({ NODE_ENV: 'test', DEV_AUTH_ENABLED: 'true' }));
    const report = inspectAppRoutePolicies(app);

    expect(report.totalRoutes).toBeGreaterThan(20);
    expect(report.unprotectedRoutes).toEqual([]);
    expect(report.protectedRoutes).toBe(report.totalRoutes);
    expect(report.policyByRoute.has('POST /api/v1/auth/dev/login')).toBe(true);
  });

  it('verifies 100% of routes in production mode have explicit policies and ZERO /dev/* routes exist', () => {
    const { app } = createApp(
      makeMockDeps({
        NODE_ENV: 'production',
        AUTH_PROVIDER: 'cas',
        DEV_AUTH_ENABLED: 'false',
        SESSION_SECRET: 'prod-strong-secret-0123456789abcdef',
        STATS_HMAC_SECRET: 'prod-strong-stats-0123456789abcdef',
      }),
    );
    const report = inspectAppRoutePolicies(app);

    expect(report.unprotectedRoutes).toEqual([]);
    for (const routeKey of report.policyByRoute.keys()) {
      expect(routeKey).not.toContain('/api/v1/auth/dev/');
    }
  });

  it('meta-test: catches an unprotected raw route mounted without policy middleware', () => {
    const { app } = createApp(makeMockDeps());
    app.get('/api/v1/unprotected-leak', (c) => c.json({ ok: true }));

    const report = inspectAppRoutePolicies(app);
    expect(report.unprotectedRoutes).toContain('GET /api/v1/unprotected-leak');
  });

  it('says for every route that changes something what the activity log shows, or why nothing', () => {
    const { app } = createApp(makeMockDeps({ NODE_ENV: 'test', DEV_AUTH_ENABLED: 'true' }));
    const routes = [...inspectAppRoutePolicies(app).policyByRoute.keys()].map((key) =>
      key.replace('/api/v1', ''),
    );
    const described = new Set([...Object.keys(ACTIVITY_RULES), ...Object.keys(NOT_LOGGED)]);

    // Add a new route to ACTIVITY_RULES or NOT_LOGGED in src/core/activity/rules.ts.
    expect(routes.filter((key) => !key.startsWith('GET ') && !described.has(key))).toEqual([]);
    expect([...described].filter((key) => !routes.includes(key))).toEqual([]);
  });
});
