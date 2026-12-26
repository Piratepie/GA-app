import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { ActivityLog } from '../../src/core/activity/index.js';
import { CasProvider } from '../../src/core/auth/cas-provider.js';
import { DevProvider } from '../../src/core/auth/dev-provider.js';
import { BadgeAwarder } from '../../src/core/badges/awarder.js';
import { InMemoryJobQueue } from '../../src/core/jobs/queue.js';
import { createLogger } from '../../src/core/logger.js';
import { MailService } from '../../src/core/mail/service.js';
import { InMemoryMailTransport } from '../../src/core/mail/transport.js';
import { Notifier } from '../../src/core/notifications/notifier.js';
import { PushSender } from '../../src/core/push/sender.js';
import { RealtimeHub } from '../../src/core/realtime/hub.js';
import { StatisticsRecorder } from '../../src/core/statistics/recorder.js';
import { LocalStorageAdapter } from '../../src/core/storage/local-adapter.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import type { AppDeps } from '../../src/types.js';
import { makeTestEnv } from '../setup/test-app.js';

function makeStaticTestDeps(staticWebDir: string): AppDeps {
  const env = makeTestEnv({ STATIC_WEB_DIR: staticWebDir });
  const logger = createLogger('silent');
  const prisma = {} as unknown as PrismaClient;
  const mail = new MailService(prisma, new InMemoryMailTransport(), env, logger);
  const realtime = new RealtimeHub();
  const push = new PushSender(prisma, env, logger);
  return {
    env,
    logger,
    prisma,
    storage: new LocalStorageAdapter(path.join(staticWebDir, '_storage')),
    mail,
    realtime,
    notifier: new Notifier(prisma, realtime, push, logger),
    push,
    jobs: new InMemoryJobQueue(),
    casProvider: new CasProvider({ casUrl: env.CAS_URL, validatePath: env.CAS_VALIDATE_PATH }),
    oauthProvider: null,
    devProvider: new DevProvider(env),
    badges: new BadgeAwarder(prisma, logger),
    statistics: new StatisticsRecorder(prisma, env.STATS_HMAC_SECRET, logger),
    rehearsal: null,
    activity: new ActivityLog(prisma, logger),
  };
}

describe('STATIC_WEB_DIR SPA fallback routing', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) await fsp.rm(dir, { recursive: true, force: true });
    }
  });

  it('returns 404 JSON for exact /api and /api/* while serving index.html for / and SPA routes', async () => {
    const staticDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ga-static-web-'));
    tempDirs.push(staticDir);
    const spaHtml = '<!doctype html><html><body><div id="root">SPA</div></body></html>';
    await fsp.writeFile(path.join(staticDir, 'index.html'), spaHtml, 'utf8');

    const { app } = createApp(makeStaticTestDeps(staticDir));

    // Exact /api must return JSON 404 (never SPA index.html)
    const exactApiRes = await app.request('/api');
    expect(exactApiRes.status).toBe(404);
    expect(exactApiRes.headers.get('content-type') ?? '').toContain('application/json');
    expect(await exactApiRes.json()).toMatchObject({
      error: { code: 'NOT_FOUND' },
    });

    // Nested unknown /api/* must also return JSON 404
    const nestedApiRes = await app.request('/api/v1/does-not-exist');
    expect(nestedApiRes.status).toBe(404);
    expect(nestedApiRes.headers.get('content-type') ?? '').toContain('application/json');
    expect(await nestedApiRes.json()).toMatchObject({
      error: { code: 'NOT_FOUND' },
    });

    // Root / and SPA client routes must serve index.html
    const rootRes = await app.request('/');
    expect(rootRes.status).toBe(200);
    expect(rootRes.headers.get('content-type') ?? '').toContain('text/html');
    expect(await rootRes.text()).toBe(spaHtml);

    const spaRouteRes = await app.request('/configurations/roles');
    expect(spaRouteRes.status).toBe(200);
    expect(spaRouteRes.headers.get('content-type') ?? '').toContain('text/html');
    expect(await spaRouteRes.text()).toBe(spaHtml);
  });

  it('lets browsers keep hashed files but always asks for the newest page', async () => {
    const staticDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ga-static-web-'));
    tempDirs.push(staticDir);
    await fsp.mkdir(path.join(staticDir, 'assets'));
    await fsp.writeFile(path.join(staticDir, 'index.html'), '<!doctype html>', 'utf8');
    await fsp.writeFile(path.join(staticDir, 'assets', 'index-abc123.js'), '', 'utf8');
    const { app } = createApp(makeStaticTestDeps(staticDir));

    const asset = await app.request('/assets/index-abc123.js');
    expect(asset.headers.get('cache-control')).toContain('immutable');
    for (const route of ['/', '/dashboard']) {
      const page = await app.request(route);
      expect(page.headers.get('cache-control')).toBe('no-cache');
      expect(page.headers.get('content-security-policy')).toContain("default-src 'self'");
    }
  });

  it('refuses a change that comes from another website', async () => {
    const staticDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ga-static-web-'));
    tempDirs.push(staticDir);
    const deps = makeStaticTestDeps(staticDir);
    const { app } = createApp(deps);
    const post = (origin: string) =>
      app.request('/api/v1/does-not-exist', { method: 'POST', headers: { origin } });

    expect((await post('https://other.esn.org')).status).toBe(403);
    expect((await post(deps.env.APP_ORIGIN)).status).toBe(404);
  });

  it('skips session DB lookups for static assets, SPA routes, and /health, and caches index.html', async () => {
    const staticDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ga-static-web-'));
    tempDirs.push(staticDir);
    await fsp.mkdir(path.join(staticDir, 'assets'));
    const spaHtml = '<!doctype html><html><body>cached</body></html>';
    await fsp.writeFile(path.join(staticDir, 'index.html'), spaHtml, 'utf8');
    await fsp.writeFile(path.join(staticDir, 'assets', 'app-123.js'), 'console.log(1);', 'utf8');

    const findSession = vi.fn();
    const queryRaw = vi.fn().mockResolvedValue([1]);
    const deps = makeStaticTestDeps(staticDir);
    deps.prisma = {
      session: { findUnique: findSession },
      $queryRaw: queryRaw,
    } as unknown as PrismaClient;

    const { app } = createApp(deps);
    // Remove index.html from disk to verify the SPA fallback serves the in-memory copy
    await fsp.unlink(path.join(staticDir, 'index.html'));

    const cookieHeader = { cookie: `${deps.env.SESSION_COOKIE_NAME}=fake-session-token` };
    expect((await app.request('/assets/app-123.js', { headers: cookieHeader })).status).toBe(200);
    const spaRes = await app.request('/dashboard', { headers: cookieHeader });
    expect(spaRes.status).toBe(200);
    expect(await spaRes.text()).toBe(spaHtml);
    expect((await app.request('/health', { headers: cookieHeader })).status).toBe(200);
    expect(findSession).not.toHaveBeenCalled();

    // API routes still load the session from PostgreSQL
    await app.request('/api/v1/does-not-exist', { headers: cookieHeader });
    expect(findSession).toHaveBeenCalledTimes(1);
  });
});
