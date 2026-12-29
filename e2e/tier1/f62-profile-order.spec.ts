import { assertWcagAA, e2eEnv, expect, loginAs, PERSONAS, test } from '../fixtures/index.js';

test.describe('Tier 1 — F62: The order of the profile', () => {
  test('T1-F62-01: Your own settings come before the long list of badges on a phone @ui', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await loginAs(page, PERSONAS.delegateNL.id);
    await page.goto(`${e2eEnv.baseUrl}/profile`);
    await expect(page.getByRole('switch', { name: 'Send me emails' })).toBeInViewport();
    await expect(page.getByRole('heading', { name: 'Your badges' })).not.toBeInViewport();
    await expect(page.getByText('Username', { exact: true })).toBeInViewport();

    // Signing out is behind the name, also for somebody without a mouse
    const account = page.getByRole('button', { name: /^Your account:/ });
    await account.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeInViewport();
    await assertWcagAA(page, 'The menu behind your name');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeHidden();
    await expect(account).toBeFocused();
  });
});
