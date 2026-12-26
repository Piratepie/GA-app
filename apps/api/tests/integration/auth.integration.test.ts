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

async function performCasLogin(
  app: TestAppBundle['app'],
  fakeCasUrl: string,
  username: string,
  options: { returnTo?: string; headers?: Record<string, string> } = {},
): Promise<{ loginRes: Response; cbRes: Response; serviceUrl: string; cookiePair: string }> {
  const loginPath =
    options.returnTo !== undefined
      ? `/api/v1/auth/cas/login?returnTo=${encodeURIComponent(options.returnTo)}`
      : '/api/v1/auth/cas/login';
  const loginRes = await app.request(loginPath);
  expect(loginRes.status).toBe(302);
  const casRedirect = loginRes.headers.get('location') ?? '';
  const serviceUrl = new URL(casRedirect).searchParams.get('service') ?? '';
  const nonce = new URL(serviceUrl).searchParams.get('nonce') ?? '';
  const cookiePair = extractCookiePair(loginRes.headers.get('set-cookie'));

  const ticket = await getCasCallbackTicket(fakeCasUrl, serviceUrl, username);
  const cbRes = await app.request(
    `/api/v1/auth/cas/callback?nonce=${encodeURIComponent(nonce)}&ticket=${encodeURIComponent(ticket)}`,
    {
      headers: {
        Cookie: cookiePair,
        ...options.headers,
      },
    },
  );
  return { loginRes, cbRes, serviceUrl, cookiePair };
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

  it('completes real CAS 2/3 round-trip with CSRF nonce, sets HttpOnly SameSite=Lax cookie with NO token in redirect URL, and revokes on logout', async () => {
    const { loginRes, cbRes, serviceUrl } = await performCasLogin(
      bundle.app,
      fakeCas.url,
      'delegate_nl',
      { returnTo: '/profile' },
    );
    const casRedirect = loginRes.headers.get('location') ?? '';
    expect(casRedirect).toContain(fakeCas.url);
    const parsedService = new URL(serviceUrl);
    expect(`${parsedService.origin}${parsedService.pathname}`).toBe(
      'http://localhost:3000/api/v1/auth/cas/callback',
    );
    expect(parsedService.searchParams.get('nonce')?.length).toBeGreaterThanOrEqual(32);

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

  it('blocks CAS Login CSRF when state cookie is missing, nonce mismatches, or cookie is replayed', async () => {
    // 1. Missing cookie (attacker sends victim directly to /cas/callback?ticket=...)
    const bareServiceUrl = 'http://localhost:3000/api/v1/auth/cas/callback';
    const bareTicket = await getCasCallbackTicket(fakeCas.url, bareServiceUrl, 'delegate_nl');
    const missingCookieRes = await bundle.app.request(
      `/api/v1/auth/cas/callback?ticket=${encodeURIComponent(bareTicket)}`,
      { headers: { Accept: 'application/json' } },
    );
    expect(missingCookieRes.status).toBe(401);
    expect(missingCookieRes.headers.get('set-cookie') ?? '').not.toContain('ga_session=');

    // 2. Nonce mismatch (cookie from victim's login, ticket/nonce from attacker's login)
    const victimLogin = await bundle.app.request('/api/v1/auth/cas/login');
    const victimCookie = extractCookiePair(victimLogin.headers.get('set-cookie'));
    const attackerLogin = await bundle.app.request('/api/v1/auth/cas/login');
    const attackerServiceUrl =
      new URL(attackerLogin.headers.get('location') ?? '').searchParams.get('service') ?? '';
    const attackerNonce = new URL(attackerServiceUrl).searchParams.get('nonce') ?? '';
    const attackerTicket = await getCasCallbackTicket(
      fakeCas.url,
      attackerServiceUrl,
      'delegate_nl',
    );
    const mismatchRes = await bundle.app.request(
      `/api/v1/auth/cas/callback?nonce=${encodeURIComponent(attackerNonce)}&ticket=${encodeURIComponent(attackerTicket)}`,
      { headers: { Cookie: victimCookie, Accept: 'text/html' } },
    );
    expect(mismatchRes.status).toBe(302);
    expect(mismatchRes.headers.get('location')).toBe(
      'http://localhost:5173/auth?error=CAS_VALIDATION_FAILED',
    );
    expect(mismatchRes.headers.get('set-cookie') ?? '').not.toContain('ga_session=');
  });

  it('lets somebody finish signing in from two tabs, each back to its own page, and only once', async () => {
    const serviceOf = (res: Response) =>
      new URL(res.headers.get('location') ?? '').searchParams.get('service') ?? '';
    const finish = async (service: string, cookie: string) => {
      const ticket = await getCasCallbackTicket(fakeCas.url, service, 'delegate_nl');
      const { pathname, search } = new URL(service);
      return bundle.app.request(`${pathname}${search}&ticket=${ticket}`, {
        headers: { Cookie: cookie },
      });
    };
    const first = await bundle.app.request('/api/v1/auth/cas/login?returnTo=/voting');
    const second = await bundle.app.request('/api/v1/auth/cas/login?returnTo=/topics', {
      headers: { Cookie: extractCookiePair(first.headers.get('set-cookie')) },
    });
    const both = extractCookiePair(second.headers.get('set-cookie'));

    const fromSecond = await finish(serviceOf(second), both);
    expect(fromSecond.headers.get('location')).toBe('http://localhost:5173/topics');
    const left = extractCookiePair(fromSecond.headers.get('set-cookie'));
    expect((await finish(serviceOf(second), left)).headers.get('location')).toContain('error=');
    const fromFirst = await finish(serviceOf(first), left);
    expect(fromFirst.headers.get('location')).toBe('http://localhost:5173/voting');
  });

  it('auto-promotes BOOTSTRAP_ADMIN user on CAS login', async () => {
    const { cbRes } = await performCasLogin(bundle.app, fakeCas.url, 'delegate_it');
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

    // 1. Restricted German user with Accept: application/json -> 403 LOGIN_RESTRICTED, NO cookie
    const { cbRes: resJson } = await performCasLogin(bundle.app, fakeCas.url, 'restricted_user', {
      headers: { Accept: 'application/json' },
    });
    expect(resJson.status).toBe(403);
    expect(resJson.headers.get('set-cookie') ?? '').not.toContain('ga_session=');
    const errBody = (await resJson.json()) as { error: { code: string } };
    expect(errBody.error.code).toBe('LOGIN_RESTRICTED');

    // 2. Restricted German user via browser HTML navigation -> 302 /auth?error=LOGIN_RESTRICTED, NO cookie
    const { cbRes: resHtml } = await performCasLogin(bundle.app, fakeCas.url, 'restricted_user', {
      headers: { Accept: 'text/html' },
    });
    expect(resHtml.status).toBe(302);
    expect(resHtml.headers.get('location')).toBe(
      'http://localhost:5173/auth?error=LOGIN_RESTRICTED',
    );
    expect(resHtml.headers.get('set-cookie') ?? '').not.toContain('ga_session=');

    // 3. Belgian admin bypasses country restriction (cannot lock themselves out)
    const { cbRes: resAdmin } = await performCasLogin(bundle.app, fakeCas.url, 'admin');
    expect(resAdmin.status).toBe(302);
    expect(resAdmin.headers.get('set-cookie') ?? '').toContain('ga_session=');

    // 4. Dutch delegate succeeds
    const { cbRes: resNl } = await performCasLogin(bundle.app, fakeCas.url, 'delegate_nl');
    expect(resNl.status).toBe(302);
    expect(resNl.headers.get('set-cookie') ?? '').toContain('ga_session=');
  });

  it('never derives CAS service callback URL from untrusted Host header and uses __Host- cookies under HTTPS', async () => {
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
      const serviceParam = new URL(location).searchParams.get('service') ?? '';
      const parsedService = new URL(serviceParam);
      expect(`${parsedService.origin}${parsedService.pathname}`).toBe(
        'https://ga.esn.org/api/v1/auth/cas/callback',
      );
      expect(serviceParam).not.toContain('evil.attacker.test');

      // Under HTTPS, return_to/state cookie uses __Host- prefix and Secure
      const loginCookie = loginRes.headers.get('set-cookie') ?? '';
      expect(loginCookie).toContain('__Host-ga_return_to=');
      expect(loginCookie).toContain('Secure');

      const nonce = parsedService.searchParams.get('nonce') ?? '';
      const ticket = await getCasCallbackTicket(fakeCas.url, serviceParam, 'delegate_nl');
      const cbRes = await bundleNoApiOrigin.app.request(
        `/api/v1/auth/cas/callback?nonce=${encodeURIComponent(nonce)}&ticket=${encodeURIComponent(ticket)}`,
        { headers: { Cookie: extractCookiePair(loginCookie) } },
      );
      expect(cbRes.status).toBe(302);
      const sessionSetCookie = cbRes.headers.get('set-cookie') ?? '';
      expect(sessionSetCookie).toContain('__Host-ga_session=');
      const hostSessionPair = sessionSetCookie
        .split(',')
        .map((s) => s.trim())
        .find((s) => s.startsWith('__Host-ga_session='))
        ?.split(';')[0];
      expect(hostSessionPair).toBeDefined();

      // Accepts __Host-ga_session and rejects an unprefixed ga_session cookie
      const okMe = await bundleNoApiOrigin.app.request('/api/v1/auth/me', {
        headers: { Cookie: hostSessionPair ?? '' },
      });
      expect(okMe.status).toBe(200);

      const unprefixed = (hostSessionPair ?? '').replace(/^__Host-/, '');
      const rejectedMe = await bundleNoApiOrigin.app.request('/api/v1/auth/me', {
        headers: { Cookie: unprefixed },
      });
      expect(rejectedMe.status).toBe(401);
    } finally {
      await bundleNoApiOrigin.cleanup();
    }
  });

  it('sanitizes control characters in returnTo on CAS login and callback without 500 error', async () => {
    const { loginRes, cbRes } = await performCasLogin(bundle.app, fakeCas.url, 'delegate_nl', {
      returnTo: '/foo\r\nSet-Cookie: pwn=1',
    });
    expect(loginRes.status).toBe(302);
    const setCookie = decodeURIComponent(loginRes.headers.get('set-cookie') ?? '');
    expect(setCookie).toContain('"returnTo":"/dashboard"');

    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.get('location')).toBe('http://localhost:5173/dashboard');
  });
});
