import type { Page } from '@playwright/test';
import { devices } from '@playwright/test';
import { assertWcagAA, e2eEnv, expect, loginAs, PERSONAS, test } from '../fixtures/index.js';

const dashboard = `${e2eEnv.baseUrl}/dashboard`;
const hint = (page: Page, name: string | RegExp) => page.getByRole('region', { name });

/** Chrome offers to install only after half a minute of use, so the test sends the offer itself. */
async function offerToInstall(page: Page, outcome: 'accepted' | 'dismissed') {
  await page.evaluate((answer) => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    window.dispatchEvent(
      Object.assign(event, {
        prompt: async () => undefined,
        userChoice: Promise.resolve({ outcome: answer }),
      }),
    );
  }, outcome);
}

test.describe('Tier 1 — F72: Installing the app', () => {
  test('T1-F72-01: An iPhone shows why and how, until somebody has added the app @ui @wcag', async ({
    browser,
  }) => {
    const { defaultBrowserType: _, ...iphone } = devices['iPhone SE'];
    const context = await browser.newContext(iphone);
    // Safari has notifications only in an app on the home screen
    await context.addInitScript(() => Reflect.deleteProperty(window, 'PushManager'));
    try {
      const page = await context.newPage();
      await loginAs(page, PERSONAS.delegateNL.id);
      await page.goto(dashboard);
      const turn = hint(page, 'Know when it is your turn');
      await expect(turn).toContainText(
        'notifications only work if this app is on your home screen',
      );
      await assertWcagAA(page, 'dashboard with the hint to install');

      await turn.getByRole('button', { name: 'Show me how' }).click();
      const steps = page.getByRole('dialog', { name: 'Add the app to your home screen' });
      await expect(steps.getByRole('listitem')).toHaveCount(4);
      await expect(steps.getByText('Tap Share')).toBeVisible();
      await assertWcagAA(page, 'steps to install');
      // Only looking at the steps is not an answer
      await page.keyboard.press('Escape');
      await expect(steps).toHaveCount(0);
      await turn.getByRole('button', { name: 'Show me how' }).click();
      await steps.getByRole('button', { name: 'I have added it' }).click();
      await expect(turn).toHaveCount(0);
      await expect(page.getByRole('main')).toBeFocused();

      await page.reload();
      await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
      await page.waitForLoadState('networkidle');
      await expect(turn).toHaveCount(0);

      await page.goto(`${e2eEnv.baseUrl}/notifications`);
      await expect(page.getByText('notifications only work if this app is on')).toBeVisible();
      await page.getByRole('button', { name: 'Show me how' }).click();
      await expect(steps).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('T1-F72-02: A laptop opens the window of the browser, and the profile keeps the button @ui', async ({
    page,
  }) => {
    await loginAs(page, PERSONAS.delegateNL.id);
    await page.goto(dashboard);
    const oneTap = hint(page, 'Keep the app one tap away');
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
    await expect(oneTap).toHaveCount(0);

    await offerToInstall(page, 'dismissed');
    await oneTap.getByRole('button', { name: 'Install the app' }).click();
    await expect(oneTap).toHaveCount(0);
    await offerToInstall(page, 'accepted');
    await page.waitForLoadState('networkidle');
    await expect(oneTap).toHaveCount(0);

    await page.getByRole('banner').getByRole('link', { name: 'Profile' }).click();
    await page.getByRole('button', { name: 'Install the app' }).click();
    await expect(page.getByText('The app is installed.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Install the app' })).toHaveCount(0);
  });

  test('T1-F72-03: It comes back in the week of an assembly, stops after three times and waits for a vote @ui', async ({
    page,
  }) => {
    const inThreeDays = new Date(Date.now() + 3 * 24 * 60 * 60_000).toISOString();
    const event = {
      id: 'f72',
      name: 'Spring Assembly',
      startsOn: inThreeDays.slice(0, 10),
      createdAt: new Date().toISOString(),
    };
    let sessions: object[] = [];
    await page.route('**/api/v1/events', (route) =>
      route.fulfill({ json: { events: [event], currentEventId: event.id } }),
    );
    await page.route('**/voting-sessions/my-pending', (route) =>
      route.fulfill({ json: { sessions } }),
    );
    await loginAs(page, PERSONAS.delegateNL.id);
    await page.goto(dashboard);
    await page.evaluate(() => {
      const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60_000);
      const closings = [daysAgo(20), daysAgo(10)].map((moment) => moment.toISOString());
      localStorage.setItem('install-hint', closings.join(','));
    });
    const ready = hint(page, 'Get ready for Spring Assembly');
    const joke = hint(page, 'Your 47 open tabs called');

    sessions = [{ sessionId: 'f72', title: 'Budget', tickets: [{ label: 'ESN Netherlands' }] }];
    await page.reload();
    await offerToInstall(page, 'accepted');
    await expect(page.getByRole('link', { name: 'Vote now' })).toBeVisible();
    await expect(ready).toHaveCount(0);

    // A joke every other time, always with the same practical line
    sessions = [];
    await page.reload();
    await offerToInstall(page, 'accepted');
    await expect(ready).toContainText('needs no app store');
    await page.reload();
    await offerToInstall(page, 'accepted');
    await expect(joke).toContainText('needs no app store');
    await expect(ready).toHaveCount(0);
    await page.reload();
    await offerToInstall(page, 'accepted');
    await ready.getByRole('button', { name: 'Do not show again' }).click();
    await expect(ready).toHaveCount(0);
  });
});
