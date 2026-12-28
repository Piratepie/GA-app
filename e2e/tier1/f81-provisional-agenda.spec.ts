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

test.describe('Tier 1 — F81: Provisional and final agenda', () => {
  test('T1-F81-01: The chair publishes a provisional and then a final agenda, and a delegate sees what changed @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const agenda = `/api/v1/agenda/${event.id}`;
    let items: Agenda['items'] = [];
    for (const title of ['Opening', 'Budget 2027']) {
      items = (await adminClient.post<Agenda>(`${agenda}/items`, { title })).body.items;
    }
    const phoneContext = await browser.newContext({ viewport: PHONE });
    try {
      const phone = await phoneContext.newPage();
      await Promise.all([loginAs(page, PERSONAS.admin.id), loginAs(phone, PERSONAS.delegateNL.id)]);
      await phone.goto(`${e2eEnv.baseUrl}/agenda?event=${event.id}`);
      await expect(phone.getByText('has not been published yet')).toBeVisible();

      await page.goto(`${e2eEnv.baseUrl}/agenda?event=${event.id}`);
      await page.getByRole('button', { name: 'Publish the provisional agenda' }).click();
      const dialog = page.getByRole('dialog');
      await assertWcagAA(page, 'The dialog to publish the provisional agenda');
      await dialog.getByRole('button', { name: 'Publish the provisional agenda' }).click();
      await expect(dialog).toHaveCount(0);

      // Nobody reloads the phone.
      await expect(phone.getByText('Provisional agenda', { exact: true })).toBeVisible();
      await expect(phone.getByRole('heading', { name: 'Budget 2027' })).toBeVisible();
      await assertWcagAA(phone, 'The provisional agenda on a phone');

      await adminClient.put(`/api/v1/agenda/items/${items[1]?.id}`, { title: 'Budget 2027/2028' });
      await phone.getByRole('link', { name: 'See what was published and what changed' }).click();
      await expect(
        phone.getByRole('heading', { name: 'Changed since the provisional agenda' }),
      ).toBeVisible();

      await page.getByRole('button', { name: 'Publish the final agenda' }).click();
      await dialog.getByRole('button', { name: 'Publish the final agenda' }).click();
      await expect(page.getByText('Final agenda', { exact: true })).toBeVisible();

      await expect(
        phone.getByRole('heading', { name: /^Final agenda, published on/ }),
      ).toBeVisible();
      await expect(phone.getByRole('region', { name: 'What is different' })).toContainText(
        'New title',
      );
      await phone.getByText('Read it as it was published').last().click();
      const provisional = phone.getByRole('region', { name: 'Provisional agenda' });
      await expect(provisional.getByRole('listitem')).toHaveText([/Opening/, /Budget 2027$/]);
      await assertWcagAA(phone, 'The versions of the agenda on a phone');
    } finally {
      await phoneContext.close();
      // An event with a published agenda cannot be deleted.
      await adminClient.post(`/api/v1/events/${event.id}/archive`, {});
    }
  });
});
