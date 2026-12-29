import type { AuthUserDto } from '../fixtures/index.js';
import {
  ApiClient,
  e2eEnv,
  expect,
  issueFakeCasTicket,
  loginApiViaDev,
  PERSONAS,
  SEEDED_PERSONA_IDS,
  test,
} from '../fixtures/index.js';

test.describe('Tier 1 — F02: Dev Login (DevProvider) & Fake CAS Container', () => {
  test('T1-F02-01: GET /api/v1/auth/dev/users lists all seeded personas @m1', async ({
    anonClient,
  }) => {
    const res = await anonClient.get<{
      users: Array<{
        id: string;
        email: string;
        isAdmin: boolean;
        isDashboardManager: boolean;
        isOpportunitiesManager: boolean;
        isBanned: boolean;
      }>;
    }>('/api/v1/auth/dev/users');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.users)).toBe(true);
    const ids = res.body.users.map((u) => u.id);
    for (const seededId of SEEDED_PERSONA_IDS) {
      expect(ids).toContain(seededId);
    }

    const admin = res.body.users.find((u) => u.id === PERSONAS.admin.id);
    const dashMgr = res.body.users.find((u) => u.id === PERSONAS.dashboardMgr.id);
    const oppMgr = res.body.users.find((u) => u.id === PERSONAS.oppMgr.id);
    const banned = res.body.users.find((u) => u.id === PERSONAS.bannedUser.id);

    expect(admin?.isAdmin).toBe(true);
    expect(dashMgr?.isDashboardManager).toBe(true);
    expect(oppMgr?.isOpportunitiesManager).toBe(true);
    expect(banned?.isBanned).toBe(true);
  });

  test('T1-F02-02: POST /api/v1/auth/dev/login authenticates seeded admin and sets HttpOnly session cookie @m1', async () => {
    const client = await ApiClient.create();
    try {
      const login = await loginApiViaDev(client, PERSONAS.admin.id);
      expect(login.status).toBe(200);
      expect(login.user?.id).toBe(PERSONAS.admin.id);
      expect(login.user?.isAdmin).toBe(true);

      const setCookie = login.setCookieHeaders.find((h) => h.startsWith('ga_session='));
      expect(setCookie).toBeDefined();
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('SameSite=Lax');
      expect(setCookie).toContain('Path=/');

      const meRes = await client.get<AuthUserDto>('/api/v1/auth/me');
      expect(meRes.status).toBe(200);
      expect(meRes.body.id).toBe(PERSONAS.admin.id);
      expect(meRes.body.isAdmin).toBe(true);
    } finally {
      await client.dispose();
    }
  });

  test('T1-F02-03: UI Dev Login picker signs in as Admin and renders Configurations nav across reload @m1 @ui', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await page.goto(`${e2eEnv.baseUrl}/auth`);
      const login = page.getByRole('dialog', { name: 'Development Login' });
      await expect(login).toBeHidden();
      await page.getByRole('button', { name: 'Development Login', exact: true }).click();
      await login.getByRole('button', { name: /Ada Admin \(admin\)/i }).click();
      await page.waitForURL(/\/dashboard$/);

      const primaryNav = page.getByRole('navigation', { name: 'Primary navigation' });
      const workspace = primaryNav.getByRole('list', { name: 'Workspace' });
      const settings = workspace.getByRole('link', { name: 'Settings' });
      await expect(settings).toBeVisible();
      await settings.click();

      await page.reload();
      await expect(settings).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('T1-F02-04: Fake CAS /serviceValidate and /p3/serviceValidate return valid CAS 2/3 XML @m1 @cas', async () => {
    const service = `${e2eEnv.apiUrl}/api/v1/auth/cas/callback`;

    const ticketV2 = await issueFakeCasTicket(PERSONAS.delegateNL.id, service);
    const v2Res = await fetch(
      `${e2eEnv.fakeCasUrl}/serviceValidate?service=${encodeURIComponent(service)}&ticket=${encodeURIComponent(ticketV2)}`,
    );
    expect(v2Res.status).toBe(200);
    expect(v2Res.headers.get('content-type') ?? '').toContain('xml');
    const v2Xml = await v2Res.text();
    expect(v2Xml).toContain('<cas:authenticationSuccess>');
    expect(v2Xml).toContain(`<cas:user>${PERSONAS.delegateNL.id}</cas:user>`);
    expect(v2Xml).toContain(`<cas:mail>${PERSONAS.delegateNL.email}</cas:mail>`);
    expect(v2Xml).toContain(`<cas:country>${PERSONAS.delegateNL.country}</cas:country>`);
    expect(v2Xml).toContain(`<cas:section>${PERSONAS.delegateNL.section}</cas:section>`);

    const ticketV3 = await issueFakeCasTicket(PERSONAS.delegateNL.id, service);
    const v3Res = await fetch(
      `${e2eEnv.fakeCasUrl}/p3/serviceValidate?service=${encodeURIComponent(service)}&ticket=${encodeURIComponent(ticketV3)}`,
    );
    expect(v3Res.status).toBe(200);
    expect(v3Res.headers.get('content-type') ?? '').toContain('xml');
    const v3Xml = await v3Res.text();
    expect(v3Xml).toContain('<cas:authenticationSuccess>');
    expect(v3Xml).toContain('<cas:roles>local.regularboardmember</cas:roles>');
  });

  test('T1-F02-05: Switching personas via Dev Login replaces session and enforces new role permissions @m1', async () => {
    const client = await ApiClient.create();
    try {
      const adminLogin = await loginApiViaDev(client, PERSONAS.admin.id);
      expect(adminLogin.status).toBe(200);
      const cfgAsAdmin = await client.get('/api/v1/configurations');
      expect(cfgAsAdmin.status).toBe(200);

      const delLogin = await loginApiViaDev(client, PERSONAS.delegateNL.id);
      expect(delLogin.status).toBe(200);

      const meRes = await client.get<AuthUserDto>('/api/v1/auth/me');
      expect(meRes.status).toBe(200);
      expect(meRes.body.id).toBe(PERSONAS.delegateNL.id);
      expect(meRes.body.isAdmin).toBe(false);

      const cfgAsDel = await client.get('/api/v1/configurations');
      expect(cfgAsDel.status).toBe(403);
    } finally {
      await client.dispose();
    }
  });
});
