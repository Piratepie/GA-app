import type { Page } from '@playwright/test';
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

      await page.goto(`${e2eEnv.baseUrl}/agenda?event=${event.id}&tab=questions`);
      await page.getByRole('button', { name: 'Procedural', exact: true }).click();
      await page
        .getByLabel('What do you want to change, and why?')
        .fill('Talk about travel before the budget, and skip the closing');
      await page.getByRole('button', { name: 'Send the question' }).click();
      await page.getByRole('button', { name: /^Answer the question of/ }).click();
      await page.getByRole('button', { name: 'Accept', exact: true }).click();
      await expect(page.getByText('Accepted', { exact: true })).toBeVisible();

      await phone.goto(`${e2eEnv.baseUrl}/agenda/history?event=${event.id}`);
      const version = phone.getByRole('region', { name: 'Chosen version' });
      await expect(version).toContainText('Changed by the assembly · No changes');
      // Nobody reloads the phone.
      await adminClient.put(`${agenda}/order`, {
        itemIds: [opening, travel, budget, closing],
        previous: [opening, budget, travel, closing],
      });
      await adminClient.delete(`/api/v1/agenda/items/${closing}`);
      await adminClient.post(`${agenda}/items`, { title: 'Party' });
      // Only what differs, with what it was and what it is.
      await expect(version.getByRole('listitem')).toHaveText([
        /Moved.*Item [23].*Item [23]/,
        /Party.*New.*Item 4/,
        /Closing.*Removed.*Item 4/,
      ]);
      await assertWcagAA(phone, 'What the assembly changed on a phone');
      // Or the whole agenda, with the changes marked in their place.
      await phone.getByRole('button', { name: 'Whole agenda' }).click();
      await expect(version.getByRole('listitem')).toHaveText([
        /Opening$/,
        /Travel fund/,
        /Budget 2027/,
        /Party.*New$/,
        /Closing.*Removed$/,
      ]);
      await expect(version.getByText('Moved', { exact: true })).toHaveCount(1);
      await expect(version.getByText('Talk about travel before the budget')).toBeVisible();
      await assertWcagAA(phone, 'The changes to the agenda on a phone');
    } finally {
      await phoneContext.close();
      const { body } = await adminClient.get<Agenda>(`/api/v1/agenda?eventId=${event.id}`);
      for (const { id } of body.items) await adminClient.delete(`/api/v1/agenda/items/${id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });

  test('T1-F79-02: Two people edit the agenda at once, and nobody undoes what the other did @ui', async ({
    adminClient,
    browser,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const agenda = `/api/v1/agenda/${event.id}`;
    await adminClient.post(`${agenda}/items`, { title: 'Budget', minutes: 10 });
    const context = await browser.newContext();
    try {
      const other = await context.newPage();
      for (const screen of [page, other]) {
        await loginAs(screen, PERSONAS.admin.id);
        await screen.goto(`${e2eEnv.baseUrl}/agenda?event=${event.id}`);
        await screen.getByRole('button', { name: 'Edit', exact: true }).click();
      }
      const title = (screen: Page) => screen.getByRole('textbox', { name: /^Title/ });
      const minutes = (screen: Page) =>
        screen.getByRole('spinbutton', { name: /^Planned minutes/ });

      // Different things go together, and nobody reloads the page.
      await title(page).fill('Finances');
      await minutes(other).fill('25');
      await minutes(other).press('Enter');
      await expect(minutes(page)).toHaveValue('25');
      await title(page).press('Enter');
      await expect(title(other)).toHaveValue('Finances');
      await expect(minutes(other)).toHaveValue('25');

      // The same thing stays as the first one saved it, and the second one hears about it.
      await title(page).fill('Mine');
      await title(other).fill('Theirs');
      await title(other).press('Enter');
      await expect(title(other)).toHaveValue('Theirs');
      await title(page).press('Enter');
      await expect(page.getByText('Somebody else just changed this')).toBeVisible();
      await expect(title(page)).toHaveValue('Theirs');
    } finally {
      await context.close();
      await adminClient.delete(agenda);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
