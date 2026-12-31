import {
  assertWcagAA,
  createCategory,
  e2eEnv,
  expect,
  loginAs,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F50: Activity log', () => {
  test('T1-F50-01: An administrator finds a change, checks the log and compares a fingerprint @m6 @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const name = uniqueRunId('Logged');
    const category = await createCategory(adminClient, name);
    await adminClient.put(`/api/v1/categories/${category.id}`, {
      name: `${name} renamed`,
      color: 'ESNorange',
    });
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/configurations?tab=activity`);
      await page.getByLabel('Name of a person or thing').fill(name);
      const changed = page.getByRole('listitem').filter({ hasText: 'Changed a category' });
      await expect(changed).toHaveCount(1);
      await expect(changed).toContainText('Administrator');
      await changed.getByRole('button', { name: '2 changes' }).click();
      const changes = page.getByRole('dialog', { name: '2 changes' });
      await expect(changes.getByText(`After: ${name} renamed`)).toBeVisible();
      await changes.getByRole('button', { name: 'Close dialog' }).click();
      await expect(page).toHaveURL(/tab=activity.*search=/);

      await page.getByRole('button', { name: 'Is the log complete?' }).click();
      const integrity = page.getByRole('dialog', { name: 'Is the log complete?' });
      const check = integrity.getByRole('button', { name: 'Check the log' });
      await check.click();
      await expect(integrity.getByText('The log is complete')).toBeVisible();
      await assertWcagAA(page, 'Activity log');
      const fingerprint = await integrity.locator('code').textContent();
      const saved = integrity.getByLabel('Fingerprint you saved earlier (optional)');
      await saved.fill(fingerprint ?? '');
      await check.click();
      await expect(integrity.getByText('Your fingerprint belongs to entry')).toBeVisible();
      await saved.fill('0'.repeat(64));
      await check.click();
      await expect(integrity.getByText('Your fingerprint is not in this log')).toBeVisible();
      await integrity.getByRole('button', { name: 'Close dialog' }).click();

      const download = page.waitForEvent('download');
      await page.getByRole('link', { name: 'Export to Excel' }).click();
      expect((await download).suggestedFilename()).toBe('activity-log.xlsx');
    } finally {
      await adminClient.delete(`/api/v1/categories/${category.id}`);
    }
  });

  test('T1-F50-02: A member cannot read the log @m6', async ({ page }) => {
    await loginViaCasUI(page, PERSONAS.delegateNL.id);
    const response = await page.request.get(`${e2eEnv.baseUrl}/api/v1/activity`);
    expect(response.status()).toBe(403);
  });
});
