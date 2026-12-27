import {
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  patchConfig,
  test,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 1 — F09: Module Registry & Feature Toggles', () => {
    test('T1-F09-01: Default public config has all 4 optional modules enabled @m1', async ({
      anonClient,
    }) => {
      const res = await anonClient.get<{
        hideQATopics: boolean;
        hideOpportunities: boolean;
        hideVoting: boolean;
        hideBadges: boolean;
      }>('/api/v1/configurations/public');
      expect(res.status).toBe(200);
      expect(res.body.hideQATopics).toBe(false);
      expect(res.body.hideOpportunities).toBe(false);
      expect(res.body.hideVoting).toBe(false);
      expect(res.body.hideBadges).toBe(false);
    });

    test('T1-F09-02: Setting hideVoting=true hides Voting nav tab and blocks /voting route in UI @m1 @ui', async ({
      adminClient,
      anonClient,
      browser,
    }) => {
      await withConfigBackup(adminClient, async () => {
        expect((await patchConfig(adminClient, { hideVoting: true })).status).toBe(200);

        const pub = await anonClient.get<{ hideVoting: boolean }>('/api/v1/configurations/public');
        expect(pub.status).toBe(200);
        expect(pub.body.hideVoting).toBe(true);

        const context = await browser.newContext();
        const page = await context.newPage();
        try {
          await loginAs(page, PERSONAS.delegateNL.id, { navigateTo: '/dashboard' });
          const primaryNav = page.getByRole('navigation', { name: 'Primary navigation' });
          await expect(primaryNav.getByRole('link', { name: 'Dashboard' })).toBeVisible();
          await expect(primaryNav.getByRole('link', { name: 'Voting' })).toHaveCount(0);

          await page.goto(`${e2eEnv.baseUrl}/voting`);
          await expect(
            page.getByRole('heading', { name: 'This part of the app is switched off' }),
          ).toBeVisible();
        } finally {
          await context.close();
        }
      });
    });

    test('T1-F09-03: Setting hideQATopics=true hides Topics nav tab while keeping Dashboard and Profile accessible @m1 @ui', async ({
      adminClient,
      browser,
    }) => {
      await withConfigBackup(adminClient, async () => {
        expect((await patchConfig(adminClient, { hideQATopics: true })).status).toBe(200);

        const context = await browser.newContext();
        const page = await context.newPage();
        try {
          await loginAs(page, PERSONAS.delegateNL.id, { navigateTo: '/dashboard' });
          const primaryNav = page.getByRole('navigation', { name: 'Primary navigation' });
          await expect(primaryNav.getByRole('link', { name: 'Topics' })).toHaveCount(0);
          await expect(primaryNav.getByRole('link', { name: 'Dashboard' })).toBeVisible();
          await expect(page.getByRole('link', { name: 'Profile' })).toBeVisible();

          await page.goto(`${e2eEnv.baseUrl}/topics`);
          await expect(
            page.getByRole('heading', { name: 'This part of the app is switched off' }),
          ).toBeVisible();
        } finally {
          await context.close();
        }
      });
    });

    test('T1-F09-04: Setting hideOpportunities=true and hideBadges=true hides Opportunities nav and persists in public config @m1 @ui', async ({
      adminClient,
      anonClient,
      browser,
    }) => {
      await withConfigBackup(adminClient, async () => {
        expect(
          (await patchConfig(adminClient, { hideOpportunities: true, hideBadges: true })).status,
        ).toBe(200);

        const pub = await anonClient.get<{ hideOpportunities: boolean; hideBadges: boolean }>(
          '/api/v1/configurations/public',
        );
        expect(pub.status).toBe(200);
        expect(pub.body.hideOpportunities).toBe(true);
        expect(pub.body.hideBadges).toBe(true);

        const context = await browser.newContext();
        const page = await context.newPage();
        try {
          await loginAs(page, PERSONAS.delegateNL.id, { navigateTo: '/dashboard' });
          const primaryNav = page.getByRole('navigation', { name: 'Primary navigation' });
          await expect(primaryNav.getByRole('link', { name: 'Opportunities' })).toHaveCount(0);

          await page.goto(`${e2eEnv.baseUrl}/opportunities`);
          await expect(
            page.getByRole('heading', { name: 'This part of the app is switched off' }),
          ).toBeVisible();
        } finally {
          await context.close();
        }
      });
    });

    test('T1-F09-05: Re-enabling hideVoting restores /api/v1/voting-sessions dynamically without restart @m2', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async () => {
        const delClient = await clientAs('delegateNL');

        expect((await patchConfig(adminClient, { hideVoting: true })).status).toBe(200);
        const disabledRes = await delClient.get<{ error: { code: string } }>(
          '/api/v1/voting-sessions',
        );
        expect(disabledRes.status).toBe(404);
        expect(disabledRes.body.error.code).toBe('MODULE_DISABLED');

        expect((await patchConfig(adminClient, { hideVoting: false })).status).toBe(200);
        const enabledRes = await delClient.get('/api/v1/voting-sessions');
        expect(enabledRes.status).toBe(200);
      });
    });
  });
