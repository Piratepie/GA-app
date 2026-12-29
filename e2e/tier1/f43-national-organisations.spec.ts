import {
  type ApiClient,
  assertWcagAA,
  attachZeroThirdPartyGuard,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  test,
} from '../fixtures/index.js';

const LIST = '/api/v1/national-organisations';
interface OrganisationDto {
  id: string;
  code: string;
  name: string;
  sectionCount: number;
  hasVotingRight: boolean;
}

/** Codes that no country has, so that this never touches a real list. */
async function removeTestOrganisations(admin: ApiClient, codes: string[]) {
  const { body } = await admin.get<{ organisations: OrganisationDto[] }>(LIST);
  for (const { id, code } of body.organisations) {
    if (codes.includes(code)) await admin.delete(`${LIST}/${id}`);
  }
}

test.describe('Tier 1 — F43: National Organisations', () => {
  test('T1-F43-01: The team adds an NO, changes several values at once, and deletes it @m6 @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const guard = attachZeroThirdPartyGuard(page);
    const codes = ['QA', 'QB'];
    await removeTestOrganisations(adminClient, codes);
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/configurations`);
      await page
        .getByRole('navigation', { name: 'Settings section' })
        .getByRole('link', { name: 'Organisations' })
        .click();
      for (const code of codes) {
        await page.getByRole('button', { name: 'New NO' }).click();
        const dialog = page.getByRole('dialog');
        await dialog.getByLabel('Country').fill(`Testland ${code}`);
        await dialog.getByLabel('Code').fill(code.toLowerCase());
        await dialog.getByLabel('Sections').fill('5');
        await dialog.getByRole('button', { name: 'Add' }).click();
        await expect(dialog).toBeHidden();
      }
      await page.getByLabel('Sections Testland QA').fill('8');
      await page.getByRole('switch', { name: 'Right to vote Testland QB' }).click();
      // Going back asks first, and staying keeps what was typed.
      const asked = page.waitForEvent('dialog').then((dialog) => dialog.dismiss());
      await page.goBack();
      await asked;
      await expect(page.getByLabel('Sections Testland QA')).toHaveValue('8');
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(page.getByText('Values saved.')).toBeVisible();
      await assertWcagAA(page, 'National Organisations');

      const { body } = await adminClient.get<{ organisations: OrganisationDto[] }>(LIST);
      expect(body.organisations.filter(({ code }) => codes.includes(code))).toMatchObject([
        { code: 'QA', sectionCount: 8, hasVotingRight: true },
        { code: 'QB', sectionCount: 5, hasVotingRight: false },
      ]);

      await page.getByRole('button', { name: 'Delete: Testland QB', exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
      await expect(page.getByText('Testland QB')).toHaveCount(0);
      guard.assertNoThirdPartyRequests();
    } finally {
      await removeTestOrganisations(adminClient, codes);
    }
  });

  test('T1-F43-02: Members can read the list and cannot change it @m6', async ({ clientAs }) => {
    const member = await clientAs('delegateNL');
    expect((await member.get(LIST)).status).toBe(200);
    expect(
      (
        await member.post(LIST, {
          code: 'QC',
          name: 'Testland QC',
          sectionCount: 1,
          hasVotingRight: true,
        })
      ).status,
    ).toBe(403);
  });
});
