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
      await expect(rows.nth(0)).toContainText(/09:00\s*Duration: 30 min/);
      await expect(rows.nth(1)).toContainText(/09:30\s*Duration: 1 h/);
      await expect(rows.nth(2)).toContainText('10:30');
      await assertWcagAA(phone, 'The agenda with clock times on a phone');

      // Somebody who follows from another time zone reads which clock this is.
      await abroad.goto(`${e2eEnv.baseUrl}/agenda?event=${event.id}`);
      await expect(abroad.getByRole('main').getByRole('listitem').nth(1)).toContainText(
        /09:30 (CEST|GMT\+2)/,
      );

      // Lunch starts much later than planned, and lasts an hour from then.
      for (const item of body.items.slice(0, 2)) {
        await adminClient.put(`${agenda}/current`, { itemId: item.id });
      }
      await Promise.all([
        page.goto(`${e2eEnv.baseUrl}/agenda?event=${event.id}`),
        phone.goto(`${e2eEnv.baseUrl}/now?event=${event.id}`),
        projector.goto(`${e2eEnv.baseUrl}/agenda/projector?event=${event.id}`),
      ]);
      const clockOf = (iso: string) =>
        new Intl.DateTimeFormat('en-GB', {
          timeStyle: 'short',
          timeZone: 'Europe/Brussels',
        }).format(new Date(iso));
      const { body: started } = await adminClient.get<{ items: { startedAt: string }[] }>(
        `/api/v1/agenda?eventId=${event.id}`,
      );
      const lunchStart = Date.parse(started.items[1]?.startedAt ?? '');
      const lunchEnd = clockOf(new Date(lunchStart + 60 * 60_000).toISOString());
      await expect(projector.getByText(new RegExp(`\\d\\s*–.*${lunchEnd}`))).toBeVisible();

      // A break that is not on the agenda: the chair decides when it ends.
      await adminClient.put(`${agenda}/current`, { itemId: null });
      await expect(phone.getByText('Next: Budget', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'More actions: Budget' }).click();
      await page
        .getByRole('group', { name: 'Budget' })
        .getByRole('button', { name: 'Edit', exact: true })
        .click();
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
      for (const screen of [phone, projector]) {
        await expect(screen.getByText(/^Next: /)).toContainText(clockOf(inTenMinutes));
      }
      await assertWcagAA(projector, 'The end of a break on the projector');
    } finally {
      await Promise.all([phoneContext.close(), abroadContext.close()]);
      for (const { id } of body.items) await adminClient.delete(`/api/v1/agenda/items/${id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });

  test('T1-F78-02: An assembly of several days opens on today, with the other days one tap away @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const agenda = `/api/v1/agenda/${event.id}`;
    let items: { id: string }[] = [];
    for (const [title, daysFromNow] of [
      ['Yesterday', -1],
      ['Today', 0],
      ['Tomorrow', 1],
    ] as const) {
      const startsAt = futureIso(daysFromNow * 24 * 60);
      items = (
        await adminClient.post<{ items: typeof items }>(`${agenda}/items`, { title, startsAt })
      ).body.items;
    }
    await adminClient.put(agenda, { isPublished: true });
    await page.setViewportSize(PHONE);
    await loginAs(page, PERSONAS.admin.id);
    try {
      const url = `${e2eEnv.baseUrl}/agenda?event=${event.id}`;
      await page.goto(url);
      const rows = page.getByRole('main').getByRole('listitem');
      await expect(rows).toContainText(['Today']);
      await assertWcagAA(page, 'The days of an assembly on a phone');

      // What the chair adds comes on the day that is open.
      await page
        .getByRole('group', { name: 'Day', exact: true })
        .getByRole('button')
        .first()
        .click();
      await expect(rows).toContainText(['Yesterday']);
      await page.getByRole('button', { name: 'Edit', exact: true }).click();
      await page.getByRole('button', { name: 'New item' }).click();
      const form = page.getByRole('dialog', { name: 'New item' });
      await form.getByLabel('Title').fill('One more thing');
      await form.getByRole('button', { name: 'Save changes' }).click();
      await page.getByRole('button', { name: 'Done editing' }).click();
      await expect(rows).toContainText(['Yesterday', 'One more thing']);

      // A link opens its item, on the day it belongs to.
      await page.goto(`${url}&item=${items[2]?.id}`);
      const details = page.getByRole('dialog', { name: 'Tomorrow' });
      await details.getByRole('button', { name: 'Close dialog' }).click();
      await expect(rows).toContainText(['Tomorrow']);
    } finally {
      const { body } = await adminClient.get<{ items: typeof items }>(
        `/api/v1/agenda?eventId=${event.id}`,
      );
      for (const { id } of body.items) await adminClient.delete(`/api/v1/agenda/items/${id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
