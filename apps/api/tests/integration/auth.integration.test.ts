import {
  createSessionCookie,
  getCasCallbackTicket,
  resetDatabase,
  type StartedFakeCas,
  seedBaseFixtures,
  startInProcessFakeCas,
} from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

function extractCookiePair(setCookieHeader: string | null): string {
  if (!setCookieHeader) throw new Error('Expected Set-Cookie header');
  const pair = setCookieHeader.split(';')[0];
  if (!pair) throw new Error('Invalid Set-Cookie header');
  return pair;
}

describe('Auth Integration (Fake CAS, HttpOnly Cookie, Live Admin Promotion, Login Restrictions)', () => {
  let fakeCas: StartedFakeCas;
  let bundle: TestAppBundle;

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    fakeCas = await startInProcessFakeCas();
    bundle = await createTestAppBundle(dbUrl, {
      CAS_URL: fakeCas.url,
      API_ORIGIN: 'http://localhost:3000',
      APP_ORIGIN: 'http://localhost:5173',
      BOOTSTRAP_ADMIN: 'delegate_it',
    });
  });

  afterAll(async () => {
    await bundle.cleanup();
    await fakeCas.stop();
  });

  beforeEach(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
  });

  it('completes real CAS 2/3 round-trip, sets HttpOnly SameSite=Lax cookie with NO token in redirect URL, and revokes on logout', async () => {
    const loginRes = await bundle.app.request('/api/v1/auth/cas/login?returnTo=/profile');
    expect(loginRes.status).toBe(302);
    const casRedirect = loginRes.headers.get('location') ?? '';
    expect(casRedirect).toContain(fakeCas.url);
    const serviceUrl = new URL(casRedirect).searchParams.get('service');
    expect(serviceUrl).toBe('http://localhost:3000/api/v1/auth/cas/callback');

    const ticket = await getCasCallbackTicket(fakeCas.url, serviceUrl ?? '', 'delegate_nl');
    const cbRes = await bundle.app.request(
      `/api/v1/auth/cas/callback?ticket=${encodeURIComponent(ticket)}`,
      {
        headers: {
          Cookie: extractCookiePair(loginRes.headers.get('set-cookie')),
        },
      },
    );

    expect(cbRes.status).toBe(302);
    const finalLocation = cbRes.headers.get('location') ?? '';
    expect(finalLocation).toBe('http://localhost:5173/profile');
    expect(finalLocation).not.toContain('token');
    expect(finalLocation).not.toContain('ticket');

    const setCookie = cbRes.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain('ga_session=');
    expect(setCookie.toLowerCase()).toContain('httponly');
    expect(setCookie.toLowerCase()).toContain('samesite=lax');

    // Find ga_session cookie specifically
    const sessionPair = setCookie
      .split(',')
      .map((s) => s.trim())
      .find((s) => s.startsWith('ga_session='))
      ?.split(';')[0];
    expect(sessionPair).toBeDefined();

    const meRes = await bundle.app.request('/api/v1/auth/me', {
      headers: { Cookie: sessionPair ?? '' },
    });
    expect(meRes.status).toBe(200);
    const me = (await meRes.json()) as { id: string; country: string; isAdmin: boolean };
    expect(me.id).toBe('delegate_nl');
    expect(me.country).toBe('Netherlands');
    expect(me.isAdmin).toBe(false);

    // Logout revokes session in PostgreSQL
    const logoutRes = await bundle.app.request('/api/v1/auth/logout', {
      method: 'POST',
      headers: { Cookie: sessionPair ?? '' },
    });
    expect(logoutRes.status).toBe(204);

    const afterLogoutRes = await bundle.app.request('/api/v1/auth/me', {
      headers: { Cookie: sessionPair ?? '' },
    });
    expect(afterLogoutRes.status).toBe(401);
  });

  it('auto-promotes BOOTSTRAP_ADMIN user on CAS login', async () => {
    const serviceUrl = 'http://localhost:3000/api/v1/auth/cas/callback';
    const ticket = await getCasCallbackTicket(fakeCas.url, serviceUrl, 'delegate_it');
    const cbRes = await bundle.app.request(
      `/api/v1/auth/cas/callback?ticket=${encodeURIComponent(ticket)}`,
    );
    expect(cbRes.status).toBe(302);

    const dbUser = await bundle.deps.prisma.user.findUnique({ where: { id: 'delegate_it' } });
    expect(dbUser?.isAdmin).toBe(true);
  });

  it('live admin promotion takes effect on the very next request without re-login (fixes v1 Bug #7)', async () => {
    const adminSession = await createSessionCookie(bundle.prismaHandle.pool, 'admin');
    const memberSession = await createSessionCookie(bundle.prismaHandle.pool, 'delegate_nl');

    // Initially forbidden
    const beforeRes = await bundle.app.request('/api/v1/configurations', {
      headers: { Cookie: memberSession.cookieHeader },
    });
    expect(beforeRes.status).toBe(403);

    // Admin fetches config and adds delegate_nl to administrators
    const getCfgRes = await bundle.app.request('/api/v1/configurations', {
      headers: { Cookie: adminSession.cookieHeader },
    });
    const cfg = (await getCfgRes.json()) as Record<string, unknown>;

    const putRes = await bundle.app.request('/api/v1/configurations', {
      method: 'PUT',
      headers: {
        Cookie: adminSession.cookieHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...cfg,
        administrators: ['admin', 'delegate_nl'],
      }),
    });
    expect(putRes.status).toBe(200);

    // Same existing member cookie immediately gains admin access!
    const afterRes = await bundle.app.request('/api/v1/configurations', {
      headers: { Cookie: memberSession.cookieHeader },
    });
    expect(afterRes.status).toBe(200);
  });

  it('enforces allowedCountries restriction (403 JSON & 302 /auth?error=LOGIN_RESTRICTED) while allowing admins', async () => {
    await bundle.deps.prisma.appConfiguration.update({
      where: { id: 1 },
      data: { allowedCountries: ['Netherlands'] },
    });

    const serviceUrl = 'http://localhost:3000/api/v1/auth/cas/callback';

    // 1. Restricted German user with Accept: application/json -> 403 LOGIN_RESTRICTED, NO cookie
    const ticketJson = await getCasCallbackTicket(fakeCas.url, serviceUrl, 'restricted_user');
    const resJson = await bundle.app.request(
      `/api/v1/auth/cas/callback?ticket=${encodeURIComponent(ticketJson)}`,
      { headers: { Accept: 'application/json' } },
    );
    expect(resJson.status).toBe(403);
    expect(resJson.headers.get('set-cookie') ?? '').not.toContain('ga_session=');
    const errBody = (await resJson.json()) as { error: { code: string } };
    expect(errBody.error.code).toBe('LOGIN_RESTRICTED');

    // 2. Restricted German user via browser HTML navigation -> 302 /auth?error=LOGIN_RESTRICTED, NO cookie
    const ticketHtml = await getCasCallbackTicket(fakeCas.url, serviceUrl, 'restricted_user');
    const resHtml = await bundle.app.request(
      `/api/v1/auth/cas/callback?ticket=${encodeURIComponent(ticketHtml)}`,
      { headers: { Accept: 'text/html' } },
    );
    expect(resHtml.status).toBe(302);
    expect(resHtml.headers.get('location')).toBe(
      'http://localhost:5173/auth?error=LOGIN_RESTRICTED',
    );
    expect(resHtml.headers.get('set-cookie') ?? '').not.toContain('ga_session=');

    // 3. Belgian admin bypasses country restriction (cannot lock themselves out)
    const ticketAdmin = await getCasCallbackTicket(fakeCas.url, serviceUrl, 'admin');
    const resAdmin = await bundle.app.request(
      `/api/v1/auth/cas/callback?ticket=${encodeURIComponent(ticketAdmin)}`,
    );
    expect(resAdmin.status).toBe(302);
    expect(resAdmin.headers.get('set-cookie') ?? '').toContain('ga_session=');

    // 4. Dutch delegate succeeds
    const ticketNl = await getCasCallbackTicket(fakeCas.url, serviceUrl, 'delegate_nl');
    const resNl = await bundle.app.request(
      `/api/v1/auth/cas/callback?ticket=${encodeURIComponent(ticketNl)}`,
    );
    expect(resNl.status).toBe(302);
    expect(resNl.headers.get('set-cookie') ?? '').toContain('ga_session=');
  });

  it('never derives CAS service callback URL from untrusted Host header when API_ORIGIN is unset', async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');

    const bundleNoApiOrigin = await createTestAppBundle(dbUrl, {
      CAS_URL: fakeCas.url,
      APP_ORIGIN: 'https://ga.esn.org',
      API_ORIGIN: undefined,
    });

    try {
      const loginRes = await bundleNoApiOrigin.app.request(
        'http://evil.attacker.test/api/v1/auth/cas/login',
      );
      expect(loginRes.status).toBe(302);
      const location = loginRes.headers.get('location') ?? '';
      const serviceParam = new URL(location).searchParams.get('service');
      expect(serviceParam).toBe('https://ga.esn.org/api/v1/auth/cas/callback');
      expect(serviceParam).not.toContain('evil.attacker.test');
    } finally {
      await bundleNoApiOrigin.cleanup();
    }
  });

  it('sanitizes control characters in returnTo on CAS login and callback without 500 error', async () => {
    const loginRes = await bundle.app.request(
      '/api/v1/auth/cas/login?returnTo=/foo%0d%0aSet-Cookie:%20pwn=1',
    );
    expect(loginRes.status).toBe(302);
    const setCookie = loginRes.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain('ga_return_to=%2Fdashboard');

    const serviceUrl = 'http://localhost:3000/api/v1/auth/cas/callback';
    const ticket = await getCasCallbackTicket(fakeCas.url, serviceUrl, 'delegate_nl');
    const cbRes = await bundle.app.request(
      `/api/v1/auth/cas/callback?ticket=${encodeURIComponent(ticket)}&returnTo=/foo%0d%0aX-Pwn:%201`,
    );
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.get('location')).toBe('http://localhost:5173/dashboard');
  });
});
