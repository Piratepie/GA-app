import {
  assertCanonicalError,
  e2eEnv,
  expect,
  patchConfig,
  test,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 2 — F06: Public App Configuration Security & Bug #18', () => {
    test('T2-F06-01: Zero-leakage check — GET /api/v1/configurations/public NEVER exposes admin/manager/ban/filter/roleMapping fields (Bug #18) @m1 @security @bug-fix', async ({
      anonClient,
    }) => {
      const res = await anonClient.get<Record<string, unknown>>('/api/v1/configurations/public');
      expect(res.status).toBe(200);

      const forbiddenKeys = [
        'administrators',
        'administratorsIds',
        'dashboardManagers',
        'dashboardManagersIds',
        'opportunitiesManagers',
        'opportunitiesManagersIds',
        'bannedUsers',
        'bannedUsersIds',
        'allowedCountries',
        'allowedSections',
        'roleMapping',
      ];
      for (const key of forbiddenKeys) {
        expect(Object.hasOwn(res.body, key)).toBe(false);
      }

      expect(res.rawText).not.toContain('banned_user');
      expect(res.rawText).not.toContain('dashboard_mgr');
      expect(res.rawText).not.toContain('opp_mgr');
    });

    test('T2-F06-02: Unauthenticated GET /api/v1/configurations returns 401 UNAUTHORIZED (Bug #18) @m1 @security @bug-fix', async ({
      anonClient,
    }) => {
      const res = await anonClient.get('/api/v1/configurations');
      expect(res.status).toBe(401);
      expect(assertCanonicalError(res).error.code).toBe('UNAUTHORIZED');
      expect(res.rawText).not.toContain('banned_user');
    });

    test('T2-F06-03: Non-admin roles (delegate_nl, dashboard_mgr, opp_mgr) calling GET /api/v1/configurations receive 403 @m1 @security @bug-fix', async ({
      clientAs,
    }) => {
      for (const role of ['delegateNL', 'dashboardMgr', 'oppMgr'] as const) {
        const client = await clientAs(role);
        const res = await client.get('/api/v1/configurations');
        expect(res.status).toBe(403);
        expect(assertCanonicalError(res).error.code).toBe('FORBIDDEN');
      }
    });

    test('T2-F06-04: Public config endpoint rejects write methods PUT and DELETE @m1 @security', async ({
      adminClient,
      anonClient,
    }) => {
      const before = await anonClient.get<{ appTitle: string }>('/api/v1/configurations/public');
      expect(before.status).toBe(200);

      const putAnon = await anonClient.put('/api/v1/configurations/public', { appTitle: 'Hacked' });
      expect([404, 405]).toContain(putAnon.status);

      const delAdmin = await adminClient.delete('/api/v1/configurations/public');
      expect([404, 405]).toContain(delAdmin.status);

      const after = await anonClient.get<{ appTitle: string }>('/api/v1/configurations/public');
      expect(after.status).toBe(200);
      expect(after.body.appTitle).toBe(before.body.appTitle);
    });

    test('T2-F06-05: XSS payload in appSubtitle is safely escaped on /auth without script execution @m1 @security @ui', async ({
      adminClient,
      browser,
    }) => {
      const xssPayload = '<img src=x onerror="window.__xss=1">';
      await withConfigBackup(adminClient, async () => {
        expect((await patchConfig(adminClient, { appSubtitle: xssPayload })).status).toBe(200);

        const context = await browser.newContext();
        const page = await context.newPage();
        try {
          await page.goto(`${e2eEnv.baseUrl}/auth`);
          await expect(page.getByText(xssPayload)).toBeVisible();
          const xssFlag = await page.evaluate(
            () => (window as unknown as Record<string, unknown>).__xss,
          );
          expect(xssFlag).toBeUndefined();
        } finally {
          await context.close();
        }
      });
    });
  });
