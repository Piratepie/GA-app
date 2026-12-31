import type { Page } from '@playwright/test';
import { devices } from '@playwright/test';
import { assertWcagAA, e2eEnv, expect, loginAs, PERSONAS, test } from '../fixtures/index.js';

// Chrome offers to install after some use. Send the offer without waiting for Chrome's timer.
async function offerToInstall(page: Page) {
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    window.dispatchEvent(
      Object.assign(event, {
        prompt: async () => undefined,
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      }),
    );
  });
}

test.describe('Tier 1 — F72: Installing the app', () => {
  test('T1-F72-01: an iPhone explains installation where people enable notifications @ui @wcag', async ({
    browser,
  }) => {
    const { defaultBrowserType: _, ...iphone } = devices['iPhone SE'];
    const context = await browser.newContext(iphone);
    await context.addInitScript(() => Reflect.deleteProperty(window, 'PushManager'));
    try {
      const page = await context.newPage();
      await loginAs(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/notifications`);
      await page.getByRole('button', { name: 'Notification settings' }).click();
      await expect(page.getByText('notifications only work if this app is on')).toBeVisible();
      const showSteps = page.getByRole('button', { name: 'Show me how' });
      await showSteps.click();
      const steps = page.getByRole('dialog', { name: 'Add the app to your home screen' });
      await expect(steps.getByRole('listitem')).toHaveCount(4);
      await expect(steps.getByText('Tap Share')).toBeVisible();
      await assertWcagAA(page, 'steps to install');
      await page.keyboard.press('Escape');
      await expect(steps).toHaveCount(0);
      await expect(showSteps).toBeFocused();
    } finally {
      await context.close();
    }
  });

  test('T1-F72-02: Chrome offers installation in the profile, not over the assembly @ui', async ({
    page,
  }) => {
    await loginAs(page, PERSONAS.delegateNL.id);
    await page.goto(`${e2eEnv.baseUrl}/dashboard`);
    await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
    await offerToInstall(page);
    const install = page.getByRole('button', { name: 'Install the app' });
    await expect(install).toHaveCount(0);
    await page.getByRole('button', { name: /^Your account:/ }).click();
    await page.getByRole('link', { name: 'Profile' }).click();
    await install.click();
    await expect(page.getByText('The app is installed.')).toBeVisible();
    await expect(install).toHaveCount(0);
  });
});
