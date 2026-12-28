import {
  assertWcagAA,
  createEvent,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  PERSONAS,
  test,
} from '../fixtures/index.js';

const PHONE = { width: 390, height: 844 };

test.describe('Tier 1 — F78: Clock times on the agenda', () => {
  test('T1-F78-01: Items follow each other on the clock, and everybody sees when to be back from a break @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const agenda = `/api/v1/agenda/${event.id}`;
    for (const item of [
      { title: 'Opening', startsAt: '2027-05-01T07:00:00.000Z', minutes: 30 },
      { title: 'Lunch', minutes: 60 },
      { title: 'Budget' },
    ]) {
      await adminClient.post(`${agenda}/items`, item);
    }
    const { body } = await adminClient.put<{ items: { id: string }[] }>(agenda, {
      isPublished: true,
    });
    const phoneContext = await browser.newContext({
      viewport: PHONE,
      locale: 'en-GB',
      timezoneId: 'Europe/Brussels',
    });
    const abroadContext = await browser.newContext({ locale: 'en-GB', timezoneId: 'UTC' });
    try {
      const [phone, abroad, projector] = await Promise.all([
        phoneContext.newPage(),
        abroadContext.newPage(),
        phoneContext.newPage(),
      ]);
      await Promise.all([
        loginAs(page, PERSONAS.admin.id),
        loginAs(phone, PERSONAS.delegateNL.id),
        loginAs(abroad, PERSONAS.delegateIT.id),
      ]);

      // Only the opening has a time of its own.
      await phone.goto(`${e2eEnv.baseUrl}/agenda?event=${event.id}`);
      const rows = phone.getByRole('main').getByRole('listitem');
      await expect(rows.nth(0)).toContainText(/09:00\s*–\s*09:30/);
      await expect(rows.nth(1)).toContainText(/09:30\s*–\s*10:30/);
      await expect(rows.nth(2)).toContainText('10:30');
      await assertWcagAA(phone, 'The agenda with clock times on a phone');

      // Somebody who follows from another time zone reads which clock this is.
      await abroad.goto(`${e2eEnv.baseUrl}/agenda?event=${event.id}`);
      await expect(abroad.getByRole('main').getByRole('listitem').nth(1)).toContainText(
        /09:30\s*–\s*10:30 (CEST|GMT\+2)/,
      );

      // A break, and the chair decides when it ends.
      await adminClient.put(`${agenda}/current`, { itemId: body.items[1]?.id });
      await adminClient.put(`${agenda}/current`, { itemId: null });
      await Promise.all([
        page.goto(`${e2eEnv.baseUrl}/now?event=${event.id}`),
        phone.goto(`${e2eEnv.baseUrl}/now?event=${event.id}`),
        projector.goto(`${e2eEnv.baseUrl}/agenda/projector?event=${event.id}`),
      ]);
      await page.getByRole('button', { name: 'More actions' }).click();
      await page.getByRole('button', { name: 'Change when the next item starts' }).click();
      const inTenMinutes = futureIso(10);
      const start = page.getByLabel('Planned start');
      await start.fill(
        await page.evaluate((iso) => {
          const date = new Date(iso);
          return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
            .toISOString()
            .slice(0, 16);
        }, inTenMinutes),
      );
      await assertWcagAA(page, 'Changing when the next item starts');
      await page.getByRole('button', { name: 'Save changes' }).click();
      const clock = new Intl.DateTimeFormat('en-GB', {
        timeStyle: 'short',
        timeZone: 'Europe/Brussels',
      }).format(new Date(inTenMinutes));
      for (const screen of [phone, projector]) {
        await expect(screen.getByText(/^Next: /)).toContainText(clock);
      }
      await assertWcagAA(projector, 'The end of a break on the projector');
    } finally {
      await Promise.all([phoneContext.close(), abroadContext.close()]);
      for (const { id } of body.items) await adminClient.delete(`/api/v1/agenda/items/${id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
