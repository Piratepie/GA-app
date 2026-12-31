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

test.describe('Tier 1 — F79: Changes to the agenda', () => {
  test('T1-F79-01: After the assembly changed the agenda, a delegate compares the previous and the new one @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const agenda = `/api/v1/agenda/${event.id}`;
    let items: Agenda['items'] = [];
    for (const title of ['Opening', 'Budget 2027', 'Travel fund', 'Closing']) {
      items = (await adminClient.post<Agenda>(`${agenda}/items`, { title })).body.items;
    }
    const [opening, budget, travel, closing] = items.map((item) => item.id);
    await adminClient.put(agenda, { isPublished: true });
    await adminClient.put(`${agenda}/current`, { itemId: opening });
    const phoneContext = await browser.newContext({ viewport: PHONE });
    try {
      const phone = await phoneContext.newPage();
      await Promise.all([loginAs(page, PERSONAS.admin.id), loginAs(phone, PERSONAS.delegateNL.id)]);
      await phone.goto(`${e2eEnv.baseUrl}/agenda?event=${event.id}`);
      await expect(phone.getByRole('heading', { name: 'Closing' })).toBeVisible();
      const link = phone.getByRole('link', { name: 'See what the assembly changed' });
      await expect(link).toHaveCount(0);

      await adminClient.post(`${agenda}/motions`, {
        kind: 'CHANGE_AGENDA',
        text: 'Talk about travel before the budget, and skip the closing',
        name: 'ESN Example',
      });
      await page.goto(`${e2eEnv.baseUrl}/now?event=${event.id}`);
      await page.getByRole('button', { name: 'Take up now' }).click();
      await page.getByRole('button', { name: 'No objections: adopt' }).click();

      // Nobody reloads the phone.
      await link.click();
      await expect(phone.getByText('No item is different yet.')).toBeVisible();
      await phone.getByText('Compare the previous and the new agenda').click();
      const previous = phone.getByRole('region', { name: 'Previous agenda' });
      const next = phone.getByRole('region', { name: 'New agenda, as it is now' });
      await expect(previous.getByRole('listitem')).toHaveCount(4);

      await adminClient.put(`${agenda}/order`, { itemIds: [opening, travel, budget, closing] });
      await adminClient.delete(`/api/v1/agenda/items/${closing}`);
      await adminClient.post(`${agenda}/items`, { title: 'Party' });
      await expect(previous.getByRole('listitem')).toContainText([
        'Opening',
        'Budget 2027',
        'Travel fund',
        /Closing.*Removed/,
      ]);
      await expect(next.getByRole('listitem')).toHaveCount(4);
      await expect(next.getByText('Moved')).toHaveCount(1);
      await expect(next.getByRole('listitem').last()).toContainText(/Party.*New/);
      await assertWcagAA(phone, 'The previous and the new agenda on a phone');
      await phone.keyboard.press('Escape');
      // The short list on the page has only what differs.
      const different = phone.getByRole('region', { name: 'What is different' });
      await expect(different.getByRole('listitem')).toContainText([
        /Closing.*Removed/,
        /Moved/,
        /Party.*New/,
      ]);
      await expect(different.getByRole('listitem')).toHaveCount(3);
      await expect(phone.getByText('Talk about travel before the budget')).toBeVisible();
      await assertWcagAA(phone, 'The changes to the agenda on a phone');
    } finally {
      await phoneContext.close();
      const { body } = await adminClient.get<Agenda>(`/api/v1/agenda?eventId=${event.id}`);
      for (const { id } of body.items) await adminClient.delete(`/api/v1/agenda/items/${id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
