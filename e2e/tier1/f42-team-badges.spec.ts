import { assertWcagAA, e2eEnv, expect, loginAs, PERSONAS, test } from '../fixtures/index.js';

test.describe('Tier 1 — F42: Badges for the teams that run the assembly', () => {
  test('T1-F42-01: An administrator adds a host to the Organising Committee, who finds the badge on a phone @m6 @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    test.setTimeout(90_000);
    const host = PERSONAS.restrictedUser;
    const badgePath = `/api/v1/users/${host.id}/badges/ORGANISING_COMMITTEE`;
    const phoneContext = await browser.newContext({
      viewport: { width: 360, height: 780 },
      hasTouch: true,
    });
    const setMembers = (members: string[]) =>
      adminClient.put('/api/v1/permission-roles/role-organising-committee', {
        name: 'Organising Committee',
        permissions: [],
        members,
      });
    try {
      expect((await setMembers([])).status).toBe(200);
      await adminClient.delete(badgePath);

      const phone = await phoneContext.newPage();
      await loginAs(phone, host.id);
      await phone.goto(`${e2eEnv.baseUrl}/profile`);
      await expect(phone.getByRole('heading', { name: 'Your badges' })).toBeVisible();
      await expect(phone.getByText('Home of the GA')).toHaveCount(0);
      await assertWcagAA(phone, 'F42 team badges on a phone');
      const overflow = await phone.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);

      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/configurations?tab=badges`);
      await page.getByRole('tab', { name: 'Automatic' }).click();
      await expect(
        page.getByRole('heading', { name: 'For the teams that run the assembly' }),
      ).toBeVisible();
      await assertWcagAA(page, 'F42 badge settings');
      await page.goto(`${e2eEnv.baseUrl}/configurations?tab=roles`);
      await page.getByRole('button', { name: 'Edit: Organising Committee', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Edit role' });
      await dialog.getByRole('tab', { name: 'Assignment' }).click();
      await dialog.getByRole('combobox').fill(host.id);
      await dialog.getByRole('combobox').press('Enter');
      await dialog.getByRole('button', { name: 'Save role' }).click();
      await expect(page.getByText('Role saved.')).toBeVisible();

      await phone.reload();
      await phone.getByRole('button', { name: 'Home of the GA' }).click();
      await expect(phone.getByRole('dialog')).toContainText('Beds, meals, microphones');
    } finally {
      await setMembers([]);
      await adminClient.delete(badgePath);
      await phoneContext.close();
    }
  });
});
