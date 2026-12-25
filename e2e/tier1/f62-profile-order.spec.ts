import { e2eEnv, expect, loginViaCasUI, PERSONAS, test } from '../fixtures/index.js';

test.describe('Tier 1 — F62: The order of the profile', () => {
  test('T1-F62-01: Your own settings come before the long list of badges on a phone @ui', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginViaCasUI(page, PERSONAS.delegateNL.id);
    await page.goto(`${e2eEnv.baseUrl}/profile`);
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
      'Preferences',
      'Your account',
      'What you may do here',
      'Your data',
      'Help and information',
      'Your badges',
    ]);
    await expect(page.getByRole('switch', { name: 'Send me emails' })).toBeInViewport();
  });
});
