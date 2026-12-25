import { readFile } from 'node:fs/promises';
import { assertWcagAA, e2eEnv, expect, loginViaCasUI, PERSONAS, test } from '../fixtures/index.js';

test.describe('Tier 1 — F57: Own data', () => {
  test('T1-F57-01: A delegate downloads their data from the profile page @m6 @ui @wcag', async ({
    page,
  }) => {
    await loginViaCasUI(page, PERSONAS.delegateNL.id);
    await page.goto(`${e2eEnv.baseUrl}/profile`);
    await expect(page.getByRole('heading', { name: 'Your data' })).toBeVisible();
    await assertWcagAA(page, 'profile');

    const downloading = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download my data' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe('my-data.json');
    const data = JSON.parse(await readFile(await download.path(), 'utf8'));
    expect(data.id).toBe(PERSONAS.delegateNL.id);
    expect(data.sessions.length).toBeGreaterThan(0);
  });
});
