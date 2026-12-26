import { createSessionCookie, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { requireModuleEnabled } from '../../src/core/modules/registry.js';
import { defineRoute, requireAuth } from '../../src/core/permissions/index.js';
import { realtimeChannels } from '../../src/core/realtime/hub.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

describe('SSE RealtimeHub & ModuleRegistry Enforcement (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    bundle = await createTestAppBundle(dbUrl);

    // Register a test-only route guarded by requireModuleEnabled('voting') on the isolated bundle
    const votingCheckRoute = defineRoute({
      method: 'get',
      path: '/api/v1/_test-voting-module',
      policy: requireAuth,
      module: 'voting',
      responses: { 200: { description: 'OK' } },
    });
    bundle.app.openapi(votingCheckRoute, (c) => c.json({ enabled: true }, 200));
  });

  afterAll(async () => {
    await bundle.cleanup();
  });

  beforeEach(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
  });

  it('rejects unauthenticated /api/v1/sse/user with 401, delivers connected + published events, and cleans up subscriber', async () => {
    const unauth = await bundle.app.request('/api/v1/sse/user');
    expect(unauth.status).toBe(401);

    const member = await createSessionCookie(bundle.prismaHandle.pool, 'delegate_nl');
    const res = await bundle.app.request('/api/v1/sse/user', {
      headers: { Cookie: member.cookieHeader },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const reader = res.body?.getReader();
    expect(reader).toBeDefined();
    if (!reader) return;

    const decoder = new TextDecoder();
    const first = await reader.read();
    const chunk1 = decoder.decode(first.value);
    expect(chunk1).toContain('event: connected');

    const channel = realtimeChannels.user('delegate_nl');
    expect(bundle.deps.realtime.subscriberCount(channel)).toBe(1);

    bundle.deps.realtime.publish(channel, 'voting.session.started', { sessionId: 'sess-123' });
    const second = await reader.read();
    const chunk2 = decoder.decode(second.value);
    expect(chunk2).toContain('event: voting.session.started');
    expect(chunk2).toContain('sess-123');

    // Close via hub and confirm subscriber count drops to 0
    bundle.deps.realtime.closeAll();
    await reader.cancel();
    expect(bundle.deps.realtime.subscriberCount(channel)).toBe(0);
  });

  it('enforces requireModuleEnabled(voting) dynamically from live AppConfiguration', async () => {
    const member = await createSessionCookie(bundle.prismaHandle.pool, 'delegate_nl');

    // Enabled by default -> 200
    const resOpen = await bundle.app.request('/api/v1/_test-voting-module', {
      headers: { Cookie: member.cookieHeader },
    });
    expect(resOpen.status).toBe(200);

    // Disable voting module -> 404 MODULE_DISABLED
    await bundle.deps.prisma.appConfiguration.update({
      where: { id: 1 },
      data: { hideVoting: true },
    });

    const resDisabled = await bundle.app.request('/api/v1/_test-voting-module', {
      headers: { Cookie: member.cookieHeader },
    });
    expect(resDisabled.status).toBe(404);
    expect(((await resDisabled.json()) as { error: { code: string } }).error.code).toBe(
      'MODULE_DISABLED',
    );

    // Verify helper export directly
    expect(typeof requireModuleEnabled).toBe('function');
  });

  it('returns 404 EVENT_NOT_FOUND for unknown eventId on agenda and starting-organisation SSE routes', async () => {
    const member = await createSessionCookie(bundle.prismaHandle.pool, 'delegate_nl');

    const agendaRes = await bundle.app.request('/api/v1/sse/agenda/nonexistent-event', {
      headers: { Cookie: member.cookieHeader },
    });
    expect(agendaRes.status).toBe(404);
    expect(((await agendaRes.json()) as { error: { code: string } }).error.code).toBe(
      'EVENT_NOT_FOUND',
    );
    expect(bundle.deps.realtime.subscriberCount(realtimeChannels.agenda('nonexistent-event'))).toBe(
      0,
    );

    const startOrgRes = await bundle.app.request(
      '/api/v1/sse/starting-organisation/nonexistent-event',
      {
        headers: { Cookie: member.cookieHeader },
      },
    );
    expect(startOrgRes.status).toBe(404);
    expect(((await startOrgRes.json()) as { error: { code: string } }).error.code).toBe(
      'EVENT_NOT_FOUND',
    );
    expect(
      bundle.deps.realtime.subscriberCount(
        realtimeChannels.startingOrganisation('nonexistent-event'),
      ),
    ).toBe(0);
  });

  it('evicts active SSE connections for the session on POST /api/v1/auth/logout', async () => {
    const member = await createSessionCookie(bundle.prismaHandle.pool, 'delegate_nl');
    const res = await bundle.app.request('/api/v1/sse/user', {
      headers: { Cookie: member.cookieHeader },
    });
    expect(res.status).toBe(200);

    const reader = res.body?.getReader();
    expect(reader).toBeDefined();
    if (!reader) return;

    await reader.read(); // connected event
    const channel = realtimeChannels.user('delegate_nl');
    expect(bundle.deps.realtime.subscriberCount(channel)).toBe(1);

    const logoutRes = await bundle.app.request('/api/v1/auth/logout', {
      method: 'POST',
      headers: { Cookie: member.cookieHeader },
    });
    expect(logoutRes.status).toBe(204);
    expect(bundle.deps.realtime.subscriberCount(channel)).toBe(0);

    await reader.cancel();
  });
});
