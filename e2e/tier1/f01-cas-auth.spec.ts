import type { AuthUserDto } from '../fixtures/index.js';
import {
  ApiClient,
  e2eEnv,
  expect,
  loginApiViaCas,
  loginViaCasUI,
  PERSONAS,
  test,
} from '../fixtures/index.js';

test.describe('Tier 1 — F01: CAS 2/3 Authentication (CasProvider)', () => {
  test('T1-F01-01: Full CAS browser login validates ticket, sets HttpOnly cookie, and lands on app @m1 @cas @ui', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await loginViaCasUI(page, PERSONAS.delegateNL.id);

      const currentUrl = page.url();
      expect(currentUrl).toMatch(/\/dashboard$/);
      expect(currentUrl).not.toContain('token=');
      expect(currentUrl).not.toContain('ticket=');

      const cookies = await context.cookies();
      const sessionCookie = cookies.find((c) => c.name === 'ga_session');
      expect(sessionCookie).toBeDefined();
      expect(sessionCookie?.httpOnly).toBe(true);
      expect(sessionCookie?.sameSite).toBe('Lax');
      expect(sessionCookie?.path).toBe('/');

      const storageDump = await page.evaluate(() => ({
        localKeys: Object.keys(window.localStorage),
        sessionKeys: Object.keys(window.sessionStorage),
      }));
      expect(storageDump.localKeys.filter((k) => /token|jwt|session/i.test(k))).toEqual([]);
      expect(storageDump.sessionKeys.filter((k) => /token|jwt|session/i.test(k))).toEqual([]);

      const meRes = await page.request.get(`${e2eEnv.apiUrl}/api/v1/auth/me`);
      expect(meRes.status()).toBe(200);
      const me = (await meRes.json()) as AuthUserDto;
      expect(me.id).toBe(PERSONAS.delegateNL.id);
      expect(me.email).toBe(PERSONAS.delegateNL.email);
      expect(me.sectionCode).toBe(PERSONAS.delegateNL.sectionCode);
      expect(me.section).toBe(PERSONAS.delegateNL.section);
      expect(me.country).toBe(PERSONAS.delegateNL.country);
      expect(me.roles).toContain('local.regularboardmember');
    } finally {
      await context.close();
    }
  });

  test('T1-F01-02: CAS callback lowercases mixed-case cas:user ID and authenticates cleanly @m1 @cas', async () => {
    const client = await ApiClient.create();
    try {
      const casRes = await loginApiViaCas(client, 'DeLeGaTe_NL');
      expect(casRes.status).toBe(302);
      const sessionSetCookie = casRes.setCookieHeaders.find((h) => h.startsWith('ga_session='));
      expect(sessionSetCookie).toBeDefined();
      expect(sessionSetCookie).toContain('HttpOnly');
      expect(sessionSetCookie).toContain('SameSite=Lax');

      const meRes = await client.get<AuthUserDto>('/api/v1/auth/me');
      expect(meRes.status).toBe(200);
      expect(meRes.body.id).toBe('delegate_nl');
    } finally {
      await client.dispose();
    }
  });

  test('T1-F01-03: Repeat CAS login rotates session cookie and refreshes profile consistently @m1 @cas', async () => {
    const client = await ApiClient.create();
    try {
      const first = await loginApiViaCas(client, PERSONAS.delegateNL.id);
      expect(first.status).toBe(302);
      const firstToken = await client.getSessionCookieValue();
      expect(firstToken).toBeTruthy();

      const second = await loginApiViaCas(client, PERSONAS.delegateNL.id);
      expect(second.status).toBe(302);
      const secondToken = await client.getSessionCookieValue();
      expect(secondToken).toBeTruthy();
      expect(secondToken).not.toBe(firstToken);

      const meRes = await client.get<AuthUserDto>('/api/v1/auth/me');
      expect(meRes.status).toBe(200);
      expect(meRes.body.id).toBe(PERSONAS.delegateNL.id);
      expect(meRes.body.section).toBe(PERSONAS.delegateNL.section);
      expect(meRes.body.country).toBe(PERSONAS.delegateNL.country);
    } finally {
      await client.dispose();
    }
  });

  test('T1-F01-04: CAS serviceValidate parses multi-valued cas:roles array and single-role array @m1 @cas', async () => {
    const multiRoleClient = await ApiClient.create();
    const singleRoleClient = await ApiClient.create();
    try {
      const multiLogin = await loginApiViaCas(multiRoleClient, PERSONAS.scrutineer.id);
      expect(multiLogin.status).toBe(302);
      const multiMe = await multiRoleClient.get<AuthUserDto>('/api/v1/auth/me');
      expect(multiMe.status).toBe(200);
      expect(Array.isArray(multiMe.body.roles)).toBe(true);
      expect(multiMe.body.roles).toHaveLength(2);
      expect(multiMe.body.roles).toEqual(
        expect.arrayContaining(['international.cnrsecretary', 'national.regularboardmember']),
      );

      const singleLogin = await loginApiViaCas(singleRoleClient, PERSONAS.delegateNL.id);
      expect(singleLogin.status).toBe(302);
      const singleMe = await singleRoleClient.get<AuthUserDto>('/api/v1/auth/me');
      expect(singleMe.status).toBe(200);
      expect(Array.isArray(singleMe.body.roles)).toBe(true);
      expect(singleMe.body.roles).toHaveLength(1);
      expect(singleMe.body.roles).toEqual(['local.regularboardmember']);
    } finally {
      await multiRoleClient.dispose();
      await singleRoleClient.dispose();
    }
  });

  test('T1-F01-05: GET /api/v1/auth/cas/login redirects to configured CAS_URL with encoded callback service @m1 @cas', async ({
    anonClient,
  }) => {
    const res = await anonClient.get('/api/v1/auth/cas/login?returnTo=%2Fprofile', {
      maxRedirects: 0,
    });
    expect(res.status).toBe(302);
    const location = res.headers.location;
    expect(location).toBeDefined();

    const redirectUrl = new URL(location ?? '');
    expect(redirectUrl.origin).toBe(new URL(e2eEnv.fakeCasUrl).origin);
    expect(redirectUrl.pathname).toBe('/login');

    const serviceParam = redirectUrl.searchParams.get('service');
    expect(serviceParam).toBeTruthy();
    const serviceUrl = new URL(serviceParam ?? '');
    expect(serviceUrl.pathname).toBe('/api/v1/auth/cas/callback');
    expect([new URL(e2eEnv.apiUrl).origin, new URL(e2eEnv.baseUrl).origin]).toContain(
      serviceUrl.origin,
    );

    const returnToCookie = res.setCookieHeaders.find((h) => h.startsWith('ga_return_to='));
    expect(returnToCookie).toBeDefined();
    expect(returnToCookie).toContain('HttpOnly');
  });
});
