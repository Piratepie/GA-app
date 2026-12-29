import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createEvent,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  test,
} from '../fixtures/index.js';

const PHONE = { width: 360, height: 740 };
const PLAYER = 'https://www.youtube-nocookie.com/**';

test.describe('Tier 1 — F46: Live stream', () => {
  test('T1-F46-01: The chair adds a stream, and a delegate watches it only after choosing to @m6 @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const url = `${e2eEnv.baseUrl}/agenda?event=${event.id}`;
    await adminClient.post(`/api/v1/agenda/${event.id}/items`, { title: 'Opening' });
    await adminClient.put(`/api/v1/agenda/${event.id}`, { isPublished: true });
    const phoneContext = await browser.newContext({ viewport: PHONE });
    try {
      const phone = await phoneContext.newPage();
      // Stands in for YouTube. The content policy of the app still decides whether it may load.
      let loads = 0;
      await phone.route(PLAYER, (route) => {
        loads += 1;
        return route.fulfill({
          contentType: 'text/html',
          body: '<html lang="en"><title>Player</title><main><h1>Fake player</h1></main></html>',
        });
      });
      await Promise.all([loginAs(page, PERSONAS.admin.id), loginAs(phone, PERSONAS.delegateNL.id)]);
      const guard = attachZeroThirdPartyGuard(phone);
      await page.goto(url);
      await phone.goto(`${e2eEnv.baseUrl}/now?event=${event.id}`);

      await page.getByRole('button', { name: 'More actions', exact: true }).click();
      await page.getByRole('button', { name: 'Live stream' }).click();
      await page.getByLabel('Address of the stream').fill('https://zoom.us/j/123456789');
      await expect(page.getByText('This cannot play inside the app')).toBeVisible();
      await page.getByLabel('Address of the stream').fill('https://youtube.com/live/aB3_-xyz789');
      await expect(page.getByText('This plays inside the app, from YouTube')).toBeVisible();
      await assertWcagAA(page, 'Dialog of the live stream');
      await page.getByRole('button', { name: 'Save changes' }).click();

      // It appears by itself, and nothing goes to YouTube yet.
      const row = phone.getByRole('button', { name: 'Live stream', exact: true });
      const consent = phone.getByRole('dialog', { name: 'Live stream' });
      const watch = consent.getByRole('button', { name: 'Watch here' });
      await row.click();
      await expect(watch).toBeVisible();
      await expect(consent.getByText('YouTube sees your IP address')).toBeVisible();
      await assertWcagAA(phone, 'Live stream on a phone');
      guard.assertNoThirdPartyRequests();
      guard.detach();

      await watch.click();
      const video = phone.frameLocator('iframe[title="Live stream"]').getByText('Fake player');
      await expect(video).toBeVisible();

      // The chair goes on with the agenda, and the video does not start again.
      await page.goto(`${e2eEnv.baseUrl}/now?event=${event.id}`);
      await page.getByRole('button', { name: 'Start with: Opening' }).click();
      await expect(phone.getByRole('button', { name: 'Ask for the floor' })).toBeVisible();
      await expect(video).toBeVisible();
      expect(loads).toBe(1);

      // Who chose to watch does not have to choose again after a visit to another page.
      await phone.goto(url);
      await phone.getByRole('link', { name: 'Go to Now' }).click();
      await expect(video).toBeVisible();
      await phone.getByRole('button', { name: 'Hide the stream' }).click();
      await expect(phone.locator('iframe')).toHaveCount(0);
      await expect(row).toBeVisible();
    } finally {
      await phoneContext.close();
      await adminClient.post(`/api/v1/events/${event.id}/archive`);
    }
  });
});
