import {
  assertCanonicalError,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  patchConfig,
  test,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 3 — T3-05: Module Toggles × Nav Visibility × API 404 MODULE_DISABLED', () => {
    test('T3-05: Hiding all 4 optional modules hides nav items and returns 404 MODULE_DISABLED on all 4 APIs @m5 @ui @invariant', async ({
      adminClient,
      browser,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async () => {
        const delClient = await clientAs('delegateNL');

        expect(
          (
            await patchConfig(adminClient, {
              hideQATopics: true,
              hideOpportunities: true,
              hideVoting: true,
              hideBadges: true,
            })
          ).status,
        ).toBe(200);

        for (const ep of [
          '/api/v1/topics',
          '/api/v1/opportunities',
          '/api/v1/voting-sessions',
          '/api/v1/badges',
        ]) {
          const res = await delClient.get(ep);
          expect(res.status).toBe(404);
          expect(assertCanonicalError(res).error.code).toBe('MODULE_DISABLED');
        }

        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        try {
          await loginViaCasUI(page, PERSONAS.delegateNL.id);
          await page.goto(`${e2eEnv.baseUrl}/dashboard`);
          const nav = page.getByRole('navigation', { name: 'Primary navigation' });
          await expect(nav).toBeVisible();
          await expect(nav.getByRole('link', { name: /dashboard/i })).toBeVisible();
          await expect(nav.getByRole('link', { name: 'Topics' })).toHaveCount(0);
          await expect(nav.getByRole('link', { name: 'Opportunities' })).toHaveCount(0);
          await expect(nav.getByRole('link', { name: 'Voting' })).toHaveCount(0);
        } finally {
          await ctx.close();
        }
      });
    });
  });
