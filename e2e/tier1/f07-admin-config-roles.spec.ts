import type { AuthUserDto } from '../fixtures/index.js';
import {
  e2eEnv,
  expect,
  getAdminConfig,
  loginViaCasUI,
  PERSONAS,
  patchConfig,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 1 — F07: Admin Configuration & Global Role Assignment', () => {
    test('T1-F07-01: Admin GET /api/v1/configurations returns complete config including roles, bans, filters, roleMapping, and votingRules @m1', async ({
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
      expect(typeof cfg.votingRules.excludeAbstentions).toBe('boolean');
      expect(typeof cfg.votingRules.simpleStrict).toBe('boolean');
      expect(typeof cfg.votingRules.twoThirdsInclusive).toBe('boolean');
    });

    test('T1-F07-02: Admin updates branding, timezone, usersOriginDisplay, and default votingRules via PUT /api/v1/configurations @m1', async ({
      adminClient,
    }) => {
      const runId = uniqueRunId('cfg');
      await withConfigBackup(adminClient, async () => {
        const update = await patchConfig(adminClient, {
          appTitle: `GA Test ${runId}`,
          timezone: 'Europe/Amsterdam',
          usersOriginDisplay: 'both',
          votingRules: {
            excludeAbstentions: false,
            simpleStrict: false,
            twoThirdsInclusive: false,
          },
        });
        expect(update.status).toBe(200);
        expect(update.body.appTitle).toBe(`GA Test ${runId}`);
        expect(update.body.timezone).toBe('Europe/Amsterdam');
        expect(update.body.usersOriginDisplay).toBe('both');
        expect(update.body.votingRules).toEqual({
          excludeAbstentions: false,
          simpleStrict: false,
          twoThirdsInclusive: false,
        });

        const persisted = await getAdminConfig(adminClient);
        expect(persisted.appTitle).toBe(`GA Test ${runId}`);
        expect(persisted.timezone).toBe('Europe/Amsterdam');
        expect(persisted.usersOriginDisplay).toBe('both');
        expect(persisted.votingRules.excludeAbstentions).toBe(false);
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

    test('T1-F07-05: Admin UI /configurations updates branding and persists across reload @m1 @ui', async ({
      adminClient,
      browser,
    }) => {
      const runId = uniqueRunId('ui_cfg');
      await withConfigBackup(adminClient, async () => {
        const context = await browser.newContext();
        const page = await context.newPage();
        try {
          await loginViaCasUI(page, PERSONAS.admin.id);
          await page.goto(`${e2eEnv.baseUrl}/configurations?tab=general`);

          await page.getByLabel('Name of the app').fill(`ESN GA UI ${runId}`);
          await page.getByLabel('Behind the name of a person').selectOption('country');
          await page.getByRole('button', { name: 'Save changes' }).click();

          await expect(page.getByText('Configuration saved successfully.')).toBeVisible();

          await page.reload();
          await expect(page.getByLabel('Name of the app')).toHaveValue(`ESN GA UI ${runId}`);
          await expect(page.getByLabel('Behind the name of a person')).toHaveValue('country');
          await expect(page.getByRole('link', { name: `ESN GA UI ${runId}` })).toBeVisible();
        } finally {
          await context.close();
        }
      });
    });
  });
