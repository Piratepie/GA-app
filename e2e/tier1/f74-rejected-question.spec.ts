import {
  assertWcagAA,
  createEvent,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  test,
} from '../fixtures/index.js';

const PHONE = { width: 390, height: 844 };

interface Agenda {
  items: { id: string }[];
}

test.describe('Tier 1 — F74: Rejected questions', () => {
  test('T1-F74-01: The chair rejects a question with a reason, which only whoever asked it sees @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const path = `/api/v1/agenda/${event.id}`;
    const { body } = await adminClient.post<Agenda>(`${path}/items`, { title: 'Budget' });
    await adminClient.put(path, { isPublished: true });
    await adminClient.put(`${path}/current`, { itemId: body.items[0]?.id });
    const asker = await browser.newContext({ viewport: PHONE });
    const other = await browser.newContext({ viewport: PHONE });
    try {
      const [askerPhone, otherPhone] = await Promise.all([asker.newPage(), other.newPage()]);
      await Promise.all([
        loginAs(page, PERSONAS.admin.id),
        loginAs(askerPhone, PERSONAS.delegateNL.id),
        loginAs(otherPhone, PERSONAS.delegateIT.id),
      ]);
      await askerPhone.request.post(`${e2eEnv.baseUrl}${path}/speakers`, {
        data: { kind: 'QUESTION', title: 'Your shoes' },
      });
      await Promise.all(
        [page, askerPhone, otherPhone].map((screen) =>
          screen.goto(`${e2eEnv.baseUrl}/now?event=${event.id}`),
        ),
      );
      await expect(otherPhone.getByText('1 request to speak')).toBeVisible();

      await page.getByRole('button', { name: /^More actions: .*: Your shoes$/ }).click();
      await page.getByRole('button', { name: 'Reject', exact: true }).click();
      const dialog = page.getByRole('dialog');
      const confirm = dialog.getByRole('button', { name: 'Reject' });
      await expect(confirm).toBeDisabled();
      await dialog.getByLabel('Why?').fill('Not about the budget');
      await assertWcagAA(page, 'Rejecting a question');
      await confirm.click();
      await expect(dialog).toHaveCount(0);

      await expect(askerPhone.getByText('Reason: Not about the budget')).toBeVisible();
      await expect(otherPhone.getByText('Nobody is waiting')).toBeVisible();
      await expect(otherPhone.getByText('Not about the budget')).toHaveCount(0);
      await page.getByText('1 question rejected').click();
      await expect(page.getByText('Reason: Not about the budget')).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCSS('opacity', '1');
      await assertWcagAA(page, 'Rejected questions for the chair');
      await assertWcagAA(askerPhone, 'A rejected question on a phone');
    } finally {
      await Promise.all([asker.close(), other.close()]);
    }
  });
});
