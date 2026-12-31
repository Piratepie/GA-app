import { assertWcagAA, e2eEnv, expect, loginViaCasUI, PERSONAS, test } from '../fixtures/index.js';

test.describe('Tier 1 — F70: The calendar in your own calendar', () => {
  test('T1-F70-01: A delegate connects Google Calendar, which can read the dates, and disconnects it again @m6 @ui @a11y', async ({
    browser,
    clientAs,
    anonClient,
  }) => {
    const manager = await clientAs('dashboardMgr');
    const delegate = await clientAs('delegateNL');
    const entry = await manager.post<{ id: string }>('/api/v1/calendar', {
      name: 'Bring your flag',
      startsAt: new Date(Date.now() + 3 * 24 * 60 * 60_000).toISOString(),
    });
    const context = await browser.newContext({
      viewport: { width: 360, height: 740 },
    });
    // The real Google stays out of the test
    await context.route('https://calendar.google.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>Google Calendar</title>' }),
    );
    const page = await context.newPage();
    try {
      await loginViaCasUI(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/calendar`);
      await page.getByRole('button', { name: 'Connect a calendar' }).click();
      const connect = page.getByRole('dialog', { name: 'Connect a calendar' });
      // Bringing a calendar into the app is for the team
      await expect(
        connect.getByRole('button', { name: /Google Calendar in this app/ }),
      ).toHaveCount(0);
      const connected = connect.getByText('Your calendar apps can read the dates of this app.');
      for (const name of ['Google Calendar', 'Apple Calendar', 'Outlook']) {
        await expect(connect.getByRole('button', { name: `Connect ${name}` })).toBeVisible();
      }
      await expect(connected).toHaveCount(0);
      await assertWcagAA(page, 'Connect a calendar');

      // Google opens in a window of its own, with the address filled in
      const [google] = await Promise.all([
        context.waitForEvent('page'),
        connect.getByRole('button', { name: 'Connect Google Calendar' }).click(),
      ]);
      await google.waitForURL(/^https:\/\/calendar\.google\.com\/calendar\/render\?cid=webcal/);
      const address = new URL(new URL(google.url()).searchParams.get('cid') ?? '');
      await google.close();
      await expect(connected).toBeVisible();
      await assertWcagAA(page, 'A connected calendar');
      const file = await anonClient.get<string>(address.pathname);
      expect(file.status).toBe(200);
      expect(String(file.body)).toContain('SUMMARY:Bring your flag');

      await connect.getByRole('button', { name: 'Disconnect', exact: true }).click();
      await page
        .getByRole('dialog', { name: 'Disconnect your calendars?' })
        .getByRole('button', { name: 'Disconnect', exact: true })
        .click();
      await expect(connect.getByRole('button', { name: 'Connect Google Calendar' })).toBeVisible();
      await expect(connected).toHaveCount(0);
      expect((await anonClient.get(address.pathname)).status).toBe(404);
    } finally {
      await context.close();
      await delegate.delete('/api/v1/calendar/subscription');
      await manager.delete(`/api/v1/calendar/${entry.body.id}`);
    }
  });
});
