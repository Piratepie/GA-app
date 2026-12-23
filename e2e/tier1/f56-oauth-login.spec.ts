import { assertWcagAA } from '../fixtures/a11y.js';
import type { AuthUserDto } from '../fixtures/index.js';
import { e2eEnv, expect, loginViaCasUI, PERSONAS, test } from '../fixtures/index.js';

test.describe('Tier 1 — F56: OAuth login of ESN Accounts', () => {
  test('T1-F56-01: Somebody who used the older login comes back to the same account with the newer one @m1 @ui', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const { id, country } = PERSONAS.scrutineer;
    try {
      await loginViaCasUI(page, id);
      await context.clearCookies();

      await page.goto(`${e2eEnv.baseUrl}/auth?returnTo=/profile`);
      await expect(page.getByRole('link', { name: 'Use the older sign-in' })).toBeVisible();
      await assertWcagAA(page, 'login with two buttons');
      await page.getByRole('link', { name: 'Sign in with ESN Accounts' }).click();
      await page.getByTestId(`fake-cas-user-${id}`).click();

      await page.waitForURL(`${e2eEnv.baseUrl}/profile`);
      await expect(page.getByText('COMMITTEE:itcom-chair')).toBeVisible();
      const me = await page.request.get(`${e2eEnv.apiUrl}/api/v1/auth/me`);
      expect((await me.json()) as AuthUserDto).toMatchObject({ id, country });
      expect((await context.cookies()).map(({ name }) => name)).not.toContain('ga_oauth');
    } finally {
      // Other tests count on the roles from the older login
      await context.clearCookies();
      await loginViaCasUI(page, id);
      await context.close();
    }
  });
});
