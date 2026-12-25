import {
  assertWcagAA,
  createOpportunity,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F65: An opportunity that opens by itself', () => {
  test('T1-F65-01: Applicants see when they can apply, and the button appears at that moment @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const opportunity = await createOpportunity(adminClient, {
      name: `Planned ${uniqueRunId('opens')}`,
      publishedSince: new Date().toISOString(),
      willOpenAt: new Date(Date.now() + 12_000).toISOString(),
      willCloseAt: new Date(Date.now() + 60 * 60_000).toISOString(),
    });
    try {
      await loginViaCasUI(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/opportunities/${opportunity.id}`);
      await expect(page.getByText('Not open yet')).toBeVisible();
      await expect(page.getByText('Opens on')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Apply' })).toHaveCount(0);
      await assertWcagAA(page, 'Opportunity that still has to open');

      // Without loading the page again
      await expect(page.getByRole('button', { name: 'Apply' }).first()).toBeVisible({
        timeout: 25_000,
      });
      await expect(page.getByText('Not open yet')).toHaveCount(0);
    } finally {
      await adminClient.delete(`/api/v1/opportunities/${opportunity.id}`);
    }
  });

  test('T1-F65-02: Saving an old form does not undo an opening by hand @ui', async ({
    adminClient,
    page,
  }) => {
    const opportunity = await createOpportunity(adminClient, {
      name: `Planned ${uniqueRunId('form')}`,
      publishedSince: new Date().toISOString(),
      willOpenAt: new Date(Date.now() + 60 * 60_000).toISOString(),
    });
    const path = `/api/v1/opportunities/${opportunity.id}`;
    try {
      await loginViaCasUI(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/opportunities/${opportunity.id}/edit`);
      await expect(page.getByLabel('Applications open at')).not.toHaveValue('');
      expect((await adminClient.post(`${path}/open`)).status).toBe(200);
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(page).toHaveURL(`${e2eEnv.baseUrl}/opportunities/${opportunity.id}`);
      await expect(page.getByRole('button', { name: 'Apply' }).first()).toBeVisible();
      await expect(page.getByText('Not open yet')).toHaveCount(0);
    } finally {
      await adminClient.delete(path);
    }
  });
});
