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
      await page.getByRole('button', { name: 'Publish agenda' }).click();
      const dialog = page.getByRole('dialog');
      await assertWcagAA(page, 'The dialog to publish the provisional agenda');
      await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
      await expect(dialog).toHaveCount(0);

      // Nobody reloads the phone.
      await expect(phone.getByText('Provisional agenda', { exact: true })).toBeVisible();
      await expect(phone.getByRole('heading', { name: 'Budget 2027' })).toBeVisible();
      await assertWcagAA(phone, 'The provisional agenda on a phone');

      await adminClient.put(`/api/v1/agenda/items/${items[1]?.id}`, {
        title: 'Budget 2027/2028',
        previous: { title: 'Budget 2027' },
      });
      await phone.goto(`${e2eEnv.baseUrl}/agenda/history?event=${event.id}`);
      const version = phone.getByRole('region', { name: 'Chosen version' });
      await expect(version).toContainText('Since it was published · 1 change');
      await expect(page.getByRole('link', { name: '1 change since then' })).toBeVisible();

      await page.getByRole('button', { name: 'Publish final agenda' }).click();
      await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
      await expect(page.getByText('Final agenda', { exact: true })).toBeVisible();

      // Members read what was sent out, but not every edit in between.
      const versions = phone.getByRole('combobox', { name: 'Versions' });
      await expect(versions.getByRole('option')).toHaveText([
        /^Now/,
        /Final agenda$/,
        /Provisional agenda$/,
      ]);
      await versions.selectOption({ index: 1 });
      await expect(version.getByRole('listitem')).toHaveText([
        /Budget 2027\/2028.*New title.*Before: Budget 2027.*After: Budget 2027\/2028$/,
      ]);
      await versions.selectOption({ index: 2 });
      await expect(version.getByRole('listitem')).toHaveText([/Opening/, /Budget 2027$/]);
      await assertWcagAA(phone, 'The versions of the agenda on a phone');
      await phone.getByRole('link', { name: 'Agenda', exact: true }).first().click();

      // Hidden, it is a draft again, whatever was published before.
      await page.getByRole('button', { name: 'More actions', exact: true }).click();
      await page.getByRole('button', { name: 'Hide the agenda' }).click();
      await dialog.getByRole('button', { name: 'Hide', exact: true }).click();
      await expect(page.getByText('Draft', { exact: true })).toBeVisible();
      await expect(page.getByText('Final agenda', { exact: true })).toHaveCount(0);
      await expect(phone.getByText('has not been published yet')).toBeVisible();
    } finally {
      await phoneContext.close();
      // An event with a published agenda cannot be deleted.
      await adminClient.post(`/api/v1/events/${event.id}/archive`, {});
    }
  });
});
