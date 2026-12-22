import type { AuthUserDto } from '../fixtures/index.js';
import {
  ApiClient,
  e2eEnv,
  expect,
  loginApiViaDev,
  loginViaCasUI,
  PERSONAS,
  patchConfig,
  test,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 1 — F04: Session Management & Live Permissions', () => {
    test('T1-F04-01: GET /api/v1/auth/me returns complete profile and live boolean role flags @m1', async ({
      clientAs,
    }) => {
      const dashClient = await clientAs('dashboardMgr');
      const res = await dashClient.get<AuthUserDto>('/api/v1/auth/me');
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(PERSONAS.dashboardMgr.id);
      expect(res.body.email).toBe(PERSONAS.dashboardMgr.email);
      expect(res.body.firstName).toBe(PERSONAS.dashboardMgr.firstName);
      expect(res.body.lastName).toBe(PERSONAS.dashboardMgr.lastName);
      expect(res.body.section).toBe(PERSONAS.dashboardMgr.section);
      expect(res.body.country).toBe(PERSONAS.dashboardMgr.country);
      expect(Array.isArray(res.body.roles)).toBe(true);
      expect(res.body.isAdmin).toBe(false);
      expect(res.body.isDashboardManager).toBe(true);
      expect(res.body.isOpportunitiesManager).toBe(false);
      expect(res.body.isBanned).toBe(false);
    });

    test('T1-F04-02: POST /api/v1/auth/logout revokes server-side DB session and clears cookie @m1', async ({
      anonClient,
    }) => {
      const delClient = await ApiClient.create();
      try {
        const login = await loginApiViaDev(delClient, PERSONAS.delegateNL.id);
        expect(login.status).toBe(200);
        const rawSession = await delClient.getSessionCookieValue();
        expect(rawSession).toBeTruthy();

        const logoutRes = await delClient.post('/api/v1/auth/logout');
        expect(logoutRes.status).toBe(204);
        const clearHeader = logoutRes.setCookieHeaders.find((h) => h.startsWith('ga_session='));
        expect(clearHeader).toBeDefined();
        expect(clearHeader).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/i);

        const meAfterLogout = await delClient.get('/api/v1/auth/me');
        expect(meAfterLogout.status).toBe(401);

        const replayRes = await anonClient.get('/api/v1/auth/me', {
          headers: { Cookie: `ga_session=${rawSession ?? ''}` },
        });
        expect(replayRes.status).toBe(401);
      } finally {
        await delClient.dispose();
      }
    });

    test('T1-F04-03: Live permission promotion to Admin takes effect immediately without re-login (Bug #7) @m1 @bug-fix', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async (orig) => {
        const delClient = await clientAs('delegateNL');

        const beforeMe = await delClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(beforeMe.status).toBe(200);
        expect(beforeMe.body.isAdmin).toBe(false);
        expect((await delClient.get('/api/v1/configurations')).status).toBe(403);

        const promo = await patchConfig(adminClient, {
          administrators: [...orig.administrators, PERSONAS.delegateNL.id],
        });
        expect(promo.status).toBe(200);

        const afterMe = await delClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(afterMe.status).toBe(200);
        expect(afterMe.body.isAdmin).toBe(true);

        const cfgAfter = await delClient.get('/api/v1/configurations');
        expect(cfgAfter.status).toBe(200);
      });
    });

    test('T1-F04-04: Session cookie sets 7-day Max-Age and secure HttpOnly/SameSite=Lax attributes @m1', async () => {
      const client = await ApiClient.create();
      try {
        const login = await loginApiViaDev(client, PERSONAS.delegateNL.id);
        expect(login.status).toBe(200);
        const setCookie = login.setCookieHeaders.find((h) => h.startsWith('ga_session='));
        expect(setCookie).toBeDefined();
        expect(setCookie).toContain('HttpOnly');
        expect(setCookie).toContain('SameSite=Lax');
        expect(setCookie).toContain('Path=/');

        const maxAgeMatch = /Max-Age=(\d+)/i.exec(setCookie ?? '');
        expect(maxAgeMatch?.[1]).toBeDefined();
        const maxAge = Number.parseInt(maxAgeMatch?.[1] ?? '0', 10);
        expect(maxAge).toBeGreaterThanOrEqual(604_800 - 60);
        expect(maxAge).toBeLessThanOrEqual(604_800 + 60);
      } finally {
        await client.dispose();
      }
    });

    test('T1-F04-05: UI Sign out button revokes session and redirects to /auth @m1 @ui', async ({
      browser,
    }) => {
      const context = await browser.newContext();
      const page = await context.newPage();
      try {
        await loginViaCasUI(page, PERSONAS.delegateNL.id);
        await page.goto(`${e2eEnv.baseUrl}/profile`);
        await expect(
          page.getByRole('heading', {
            name: `${PERSONAS.delegateNL.firstName} ${PERSONAS.delegateNL.lastName}`,
          }),
        ).toBeVisible();

        await page.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
        await page.waitForURL(/\/auth/);

        await page.goto(`${e2eEnv.baseUrl}/dashboard`);
        await page.waitForURL(/\/auth/);

        const cookies = await context.cookies();
        expect(cookies.find((c) => c.name === 'ga_session')).toBeUndefined();
      } finally {
        await context.close();
      }
    });
  });
