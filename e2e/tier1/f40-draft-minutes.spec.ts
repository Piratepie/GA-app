import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import {
  assertWcagAA,
  createEvent,
  e2eEnv,
  expect,
  loginAs,
  loginViaCasUI,
  PERSONAS,
  test,
} from '../fixtures/index.js';

const PHONE = { width: 360, height: 740 };

async function downloadFrom(page: Page, link: Locator, fileName: string): Promise<Buffer> {
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(fileName);
  return readFile(await download.path());
}

test.describe('Tier 1 — F40: Draft minutes', () => {
  test('T1-F40-01: The chair downloads the draft minutes on a laptop and on a phone, and delegates cannot @m6 @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const api = `/api/v1/agenda/${event.id}`;
    await adminClient.post(`${api}/items`, { title: 'Opening' });
    await adminClient.put(api, { isPublished: true });
    const delegateContext = await browser.newContext({ viewport: PHONE });
    try {
      const delegate = await delegateContext.newPage();
      await Promise.all([
        loginAs(page, PERSONAS.admin.id),
        loginViaCasUI(delegate, PERSONAS.delegateNL.id),
      ]);
      const url = `${e2eEnv.baseUrl}/agenda?event=${event.id}`;
      await page.goto(url);

      for (const viewport of [{ width: 1280, height: 800 }, PHONE]) {
        await page.setViewportSize(viewport);
        const more = page.getByRole('button', { name: 'More actions', exact: true });
        await more.click();
        const markdown = page.getByRole('link', { name: 'Draft minutes (Markdown)' });
        await expect(markdown).toBeVisible();
        const width = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(width).toBeLessThanOrEqual(viewport.width);
        await assertWcagAA(page, `Agenda with draft minutes at ${viewport.width} px`);
        const text = await downloadFrom(page, markdown, `${event.name} - draft minutes.md`);
        expect(text.toString()).toContain('### Opening');
        const word = page.getByRole('link', { name: 'Draft minutes (Word)' });
        await more.click();
        // A .docx file is a zip archive
        const file = await downloadFrom(page, word, `${event.name} - draft minutes.docx`);
        expect(file.subarray(0, 2).toString()).toBe('PK');
      }

      await delegate.goto(url);
      await expect(delegate.getByRole('heading', { name: 'Opening' })).toBeVisible();
      await expect(
        delegate.getByRole('link', { name: /Draft minutes/, includeHidden: true }),
      ).toHaveCount(0);
      const refused = await delegate.request.get(`${e2eEnv.baseUrl}/api/v1/minutes/${event.id}`);
      expect(refused.status()).toBe(403);
    } finally {
      await delegateContext.close();
      const { body } = await adminClient.get<{ items: { id: string }[] }>(
        `/api/v1/agenda?eventId=${event.id}`,
      );
      for (const { id } of body.items) await adminClient.delete(`/api/v1/agenda/items/${id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
