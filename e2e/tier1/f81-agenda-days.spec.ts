import {
  assertWcagAA,
  createCategory,
  createEvent,
  createTopic,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  test,
} from '../fixtures/index.js';

const PHONE = { width: 390, height: 844 };
const DAY = 24 * 60;

interface Agenda {
  items: { id: string; startedAt: string | null }[];
}

test.describe('Tier 1 — F81: The agenda by day', () => {
  test('T1-F81-01: A delegate sees how long an item takes and when the next one starts, goes to the topic of an item, and opens the calendar @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const category = await createCategory(adminClient);
    const topic = await createTopic(adminClient, {
      type: 'LIVE',
      name: 'Budget questions',
      content: '<p>Ask about the travel fund.</p>',
      categoryId: category.id,
      eventId: event.id,
      publishedSince: new Date().toISOString(),
    });
    const path = `/api/v1/agenda/${event.id}`;
    const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
    let items: Agenda['items'] = [];
    const phoneContext = await browser.newContext({ viewport: PHONE });
    try {
      // The opening is taken up 20 minutes later than planned.
      for (const item of [
        { title: 'Opening', startsAt: inMinutes(-20), minutes: 30 },
        { title: 'Budget', minutes: 45, topicId: topic.id },
        { title: 'Elections', startsAt: inMinutes(DAY), minutes: 60 },
      ]) {
        items = (await adminClient.post<Agenda>(`${path}/items`, item)).body.items;
      }
      await adminClient.put(path, { isPublished: true });
      const { body: started } = await adminClient.put<Agenda>(`${path}/current`, {
        itemId: items[0]?.id,
      });
      const openingStart = Date.parse(started.items[0]?.startedAt ?? '');
      const phone = await phoneContext.newPage();
      await Promise.all([
        loginAs(page, PERSONAS.delegateNL.id),
        loginAs(phone, PERSONAS.delegateIT.id),
      ]);
      const url = `${e2eEnv.baseUrl}/agenda?event=${event.id}`;
      await Promise.all([page.goto(url), phone.goto(url)]);

      const budgetStart = await page.evaluate(
        (time) =>
          new Intl.DateTimeFormat(navigator.language, {
            timeStyle: 'short',
            timeZone: 'Europe/Brussels',
          }).format(time),
        openingStart + 30 * 60_000,
      );
      for (const screen of [page, phone]) {
        const rows = screen.locator('main li[id^="item-"]');
        await expect(rows).toHaveCount(2);
        // Time taken / time planned (difference), and what comes after it moves along.
        await expect(rows.nth(0)).toContainText(/\d:\d\d \/ 30:00\s*\(-\d+:\d\d\)/);
        await expect(rows.nth(1)).toContainText(budgetStart);
        await expect(rows.nth(1)).toContainText('45 min');
        await assertWcagAA(screen, 'A day of the agenda');
      }

      await page.getByRole('button', { name: 'Calendar', exact: true }).click();
      await phone.getByRole('button', { name: 'Calendar', exact: true }).click();
      // Days beside each other on a laptop, and one day on a phone.
      await expect(page.getByText('3. Elections')).toBeVisible();
      await expect(phone.getByRole('link', { name: /2\. Budget/ })).toBeVisible();
      await expect(phone.getByText('3. Elections')).toHaveCount(0);
      await phone
        .getByRole('group', { name: 'Day', exact: true })
        .getByRole('button')
        .last()
        .click();
      await expect(phone.getByText('3. Elections')).toBeVisible();
      await assertWcagAA(page, 'The calendar of an assembly');
      await assertWcagAA(phone, 'The calendar of a day on a phone');

      // The view is in the address, and an item goes to its topic.
      await expect(page).toHaveURL(/view=calendar/);
      await page.getByRole('link', { name: /2\. Budget/ }).click();
      await expect(page.getByRole('heading', { name: 'Budget questions' })).toBeVisible();
      await page.goto(url);
      await page.getByRole('link', { name: 'Budget', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Budget questions' })).toBeVisible();
    } finally {
      await phoneContext.close();
      for (const { id } of items) await adminClient.delete(`/api/v1/agenda/items/${id}`);
      await adminClient.post(`/api/v1/events/${event.id}/archive`);
    }
  });
});
