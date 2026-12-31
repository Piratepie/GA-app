import type { AuthUserDto } from '../fixtures/index.js';
import {
  AT_LEAST_TWO_THIRDS,
  assertWcagAA,
  e2eEnv,
  expect,
  getAdminConfig,
  loginAs,
  PERSONAS,
  patchConfig,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 1 — F07: Admin Configuration & Global Role Assignment', () => {
    test('T1-F07-01: Admin GET /api/v1/configurations returns complete config including roles, bans, filters, roleMapping, and majorities @m1', async ({
      adminClient,
    }) => {
      const cfg = await getAdminConfig(adminClient);
      expect(cfg.appTitle.length).toBeGreaterThan(0);
      expect(Array.isArray(cfg.administrators)).toBe(true);
      expect(cfg.administrators.length).toBeGreaterThanOrEqual(1);
      expect(cfg.administrators).toContain(PERSONAS.admin.id);
      expect(Array.isArray(cfg.dashboardManagers)).toBe(true);
      expect(Array.isArray(cfg.opportunitiesManagers)).toBe(true);
      expect(Array.isArray(cfg.bannedUsers)).toBe(true);
      expect(Array.isArray(cfg.allowedCountries)).toBe(true);
      expect(Array.isArray(cfg.allowedSections)).toBe(true);
      expect(Object.keys(cfg.roleMapping).length).toBe(10);
      expect(cfg.majorities.map(({ id }) => id)).toEqual(['RELATIVE', 'SIMPLE', 'TWO_THIRDS']);
    });

    test('T1-F07-02: Admin updates branding, timezone, usersOriginDisplay, and majorities via PUT /api/v1/configurations @m1', async ({
      adminClient,
    }) => {
      const runId = uniqueRunId('cfg');
      await withConfigBackup(adminClient, async (before) => {
        const majorities = [...before.majorities, AT_LEAST_TWO_THIRDS];
        const update = await patchConfig(adminClient, {
          appTitle: `GA Test ${runId}`,
          timezone: 'Europe/Amsterdam',
          usersOriginDisplay: 'both',
          majorities,
        });
        expect(update.status).toBe(200);
        expect(update.body.appTitle).toBe(`GA Test ${runId}`);
        expect(update.body.timezone).toBe('Europe/Amsterdam');
        expect(update.body.usersOriginDisplay).toBe('both');
        expect(update.body.majorities).toEqual(majorities);

        const persisted = await getAdminConfig(adminClient);
        expect(persisted.appTitle).toBe(`GA Test ${runId}`);
        expect(persisted.timezone).toBe('Europe/Amsterdam');
        expect(persisted.usersOriginDisplay).toBe('both');
        expect(persisted.majorities).toEqual(majorities);
      });
    });

    test('T1-F07-03: Admin assigns and revokes dashboardManagers and opportunitiesManagers with immediate reflection @m1', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async (orig) => {
        const delClient = await clientAs('delegateNL');

        const addRes = await patchConfig(adminClient, {
          dashboardManagers: [...orig.dashboardManagers, PERSONAS.delegateNL.id],
          opportunitiesManagers: [...orig.opportunitiesManagers, PERSONAS.delegateNL.id],
        });
        expect(addRes.status).toBe(200);

        const afterAdd = await delClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(afterAdd.status).toBe(200);
        expect(afterAdd.body.isDashboardManager).toBe(true);
        expect(afterAdd.body.isOpportunitiesManager).toBe(true);

        const removeRes = await patchConfig(adminClient, {
          dashboardManagers: orig.dashboardManagers.filter((u) => u !== PERSONAS.delegateNL.id),
          opportunitiesManagers: orig.opportunitiesManagers.filter(
            (u) => u !== PERSONAS.delegateNL.id,
          ),
        });
        expect(removeRes.status).toBe(200);

        const afterRemove = await delClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(afterRemove.status).toBe(200);
        expect(afterRemove.body.isDashboardManager).toBe(false);
        expect(afterRemove.body.isOpportunitiesManager).toBe(false);
      });
    });

    test('T1-F07-04: Admin adds and removes a user in bannedUsers with live /auth/me reflection @m1', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async (orig) => {
        const targetClient = await clientAs('delegateIT');

        const banRes = await patchConfig(adminClient, {
          bannedUsers: [...orig.bannedUsers, PERSONAS.delegateIT.id],
        });
        expect(banRes.status).toBe(200);

        const meBanned = await targetClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(meBanned.status).toBe(200);
        expect(meBanned.body.isBanned).toBe(true);

        const unbanRes = await patchConfig(adminClient, {
          bannedUsers: orig.bannedUsers.filter((u) => u !== PERSONAS.delegateIT.id),
        });
        expect(unbanRes.status).toBe(200);

        const meUnbanned = await targetClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(meUnbanned.status).toBe(200);
        expect(meUnbanned.body.isBanned).toBe(false);
      });
    });

    test('T1-F07-06: The settings workspace starts with usable controls on a narrow phone @m1 @ui', async ({
      adminClient,
      browser,
    }) => {
      await withConfigBackup(adminClient, async () => {
        const context = await browser.newContext({
          viewport: { width: 320, height: 568 },
          isMobile: true,
          hasTouch: true,
        });
        try {
          const page = await context.newPage();
          await loginAs(page, PERSONAS.admin.id);
          await page.goto(`${e2eEnv.baseUrl}/configurations`);
          const name = page.getByLabel('Name of the app');
          const section = page.getByRole('combobox', { name: 'Settings section' });
          await expect(name).toBeInViewport({ ratio: 1 });
          await expect(page.getByLabel('Contact address')).toBeInViewport({ ratio: 1 });
          await expect(page.locator('main select, main datalist')).toHaveCount(0);
          await assertWcagAA(page, 'Settings workspace on a narrow phone');
          const open = async (name: string) => {
            await section.tap();
            await page.getByRole('option', { name, exact: true }).tap();
          };
          await open('Assembly: Rules');
          await expect(
            page.getByRole('heading', { name: 'Assembly Rules', level: 1 }),
          ).toBeVisible();
          await open('App: Basics');
          const timezone = page.getByLabel('Time zone', { exact: true });
          await timezone.fill('Lisbon');
          await page.getByRole('option', { name: 'Europe/Lisbon' }).tap();
          await expect(timezone).toHaveValue('Europe/Lisbon');
          await name.fill('Assembly workspace');
          await open('App: Modules');
          await expect(page.getByRole('switch', { name: 'Voting' })).toBeVisible();
          await open('App: Basics');
          await expect(name).toHaveValue('Assembly workspace');
          const save = page.getByRole('button', { name: 'Save changes' });
          await expect(save).toBeInViewport({ ratio: 1 });
          await save.tap();
          await expect(page.getByText('Settings saved.')).toBeVisible();
          await page.reload();
          await expect(name).toHaveValue('Assembly workspace');
          await expect(timezone).toHaveValue('Europe/Lisbon');
        } finally {
          await context.close();
        }
      });
    });

    test('T1-F07-05: Admin UI /configurations updates branding and persists across reload @m1 @ui', async ({
      adminClient,
      browser,
    }) => {
      const runId = uniqueRunId('ui_cfg');
      await withConfigBackup(adminClient, async () => {
        const context = await browser.newContext();
        const page = await context.newPage();
        try {
          await loginAs(page, PERSONAS.admin.id);
          await page.goto(`${e2eEnv.baseUrl}/configurations`);

          await page.getByLabel('Name of the app').fill(`ESN GA UI ${runId}`);
          await page.getByRole('button', { name: 'Save changes' }).click();
          await expect(page.getByText('Settings saved.')).toBeVisible();
          await page.reload();
          await expect(page.getByLabel('Name of the app')).toHaveValue(`ESN GA UI ${runId}`);

          const tools = page.getByRole('navigation', { name: 'Settings section' });
          await tools.getByRole('link', { name: 'Appearance' }).click();
          const legal = page.getByRole('tab', { name: 'Legal', exact: true });
          await legal.click();
          await page.getByLabel('Organisation', { exact: true }).fill(`ESN ${runId}`);
          await page.getByRole('button', { name: 'Save changes' }).click();

          await expect(page.getByText('Settings saved.')).toBeVisible();

          await page.reload();
          await expect(page.getByLabel('Name of the app')).toHaveCount(0);
          await legal.click();
          await expect(page.getByLabel('Organisation', { exact: true })).toHaveValue(
            `ESN ${runId}`,
          );
          await expect(page.getByRole('link', { name: `ESN GA UI ${runId}` })).toBeVisible();
        } finally {
          await context.close();
        }
      });
    });
  });
