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

test.describe('Tier 1 — F73: Questions that were covered already', () => {
  test('T1-F73-01: Whoever asked a question and the chair mark it as covered, and everybody sees by whom @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const path = `/api/v1/agenda/${event.id}`;
    const { body } = await adminClient.post<Agenda>(`${path}/items`, { title: 'Budget' });
    await adminClient.put(path, { isPublished: true });
    await adminClient.put(`${path}/current`, { itemId: body.items[0]?.id });
    const phoneContext = await browser.newContext({ viewport: PHONE });
    try {
      const phone = await phoneContext.newPage();
      await Promise.all([loginAs(page, PERSONAS.admin.id), loginAs(phone, PERSONAS.delegateNL.id)]);
      for (const title of ['Travel costs', 'The venue']) {
        await phone.request.post(`${e2eEnv.baseUrl}${path}/speakers`, {
          data: { kind: 'QUESTION', title },
        });
      }
      await Promise.all(
        [page, phone].map((screen) => screen.goto(`${e2eEnv.baseUrl}/now?event=${event.id}`)),
      );
      await expect(phone.getByText('You are number 1 and 2')).toBeVisible();

      await phone.getByRole('button', { name: 'Already covered: Travel costs' }).click();
      const phoneDialog = phone.getByRole('dialog');
      const confirm = phoneDialog.getByRole('button', { name: 'Already covered' });
      await expect(confirm).toBeDisabled();
      await phoneDialog.getByLabel('Who covered it?').fill('The Treasurer');
      await assertWcagAA(phone, 'Marking a question as covered on a phone');
      await confirm.click();
      await expect(phoneDialog).toHaveCount(0);
      await expect(phone.getByText('Already covered by The Treasurer').first()).toBeVisible();
      await expect(phone.getByText('You are number 1 on')).toBeVisible();

      await page.getByRole('button', { name: /^More actions: .*: The venue$/ }).click();
      await page.getByRole('button', { name: 'Already covered', exact: true }).click();
      await page.getByLabel('Who covered it?').fill('Ruben from Spain');
      await page.getByRole('dialog').getByRole('button', { name: 'Already covered' }).click();
      await expect(page.getByText('Nobody is waiting')).toBeVisible();
      await page.getByText('2 questions already covered').click();
      await expect(page.getByText('Already covered by The Treasurer')).toBeVisible();
      await expect(phone.getByText('Already covered by Ruben from Spain').first()).toBeVisible();
      await assertWcagAA(page, 'Covered questions for the chair');
      await assertWcagAA(phone, 'Covered questions on a phone');
    } finally {
      await phoneContext.close();
    }
  });
});
