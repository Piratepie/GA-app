import { assertWcagAA, e2eEnv, expect, loginViaCasUI, PERSONAS, test } from '../fixtures/index.js';

test.describe('Tier 1 — F70: The calendar in your own calendar', () => {
  test('T1-F70-01: A delegate gets an address that calendar apps can read, and stops it again @m6 @ui @a11y', async ({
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
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    try {
      await loginViaCasUI(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/calendar`);
      await page.getByRole('link', { name: 'Show in my own calendar' }).click();
      await page.getByRole('button', { name: 'Get my address' }).click();
      await page.getByText('Another calendar app').click();
      const address = await page.getByLabel('Your address').inputValue();
      const webcal = address.replace(/^https?:/, 'webcal:');
      await expect(page.getByRole('link', { name: 'Add to Google Calendar' })).toHaveAttribute(
        'href',
        `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`,
      );
      await expect(
        page.getByRole('link', { name: 'Open in Apple Calendar or Outlook' }),
      ).toHaveAttribute('href', webcal);
      await page.getByText('Good to know').click();
      await expect(page.getByText(/That can take a day/)).toBeVisible();
      await assertWcagAA(page, 'Show in my own calendar');

      await page.getByRole('button', { name: 'Copy address' }).click();
      await expect(page.getByText(/^Address copied/)).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(address);

      const { pathname } = new URL(address);
      const file = await anonClient.get<string>(pathname);
      expect(file.status).toBe(200);
      expect(String(file.body)).toContain('SUMMARY:Bring your flag');

      await page.getByText('Stop sharing').click();
      await page.getByRole('button', { name: 'Stop my address' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Stop sharing' }).click();
      await expect(page.getByRole('button', { name: 'Get my address' })).toBeVisible();
      expect((await anonClient.get(pathname)).status).toBe(404);
    } finally {
      await context.close();
      await delegate.delete('/api/v1/calendar/subscription');
      await manager.delete(`/api/v1/calendar/${entry.body.id}`);
    }
  });
});
