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

test.describe('Tier 1 — F36: Live agenda', () => {
  test('T1-F36-01: The chair prepares, publishes and leads the agenda, and every screen follows @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const url = `${e2eEnv.baseUrl}/agenda?event=${event.id}`;
    const phoneContext = await browser.newContext({ viewport: PHONE });
    try {
      const phone = await phoneContext.newPage();
      await Promise.all([loginAs(page, PERSONAS.admin.id), loginAs(phone, PERSONAS.delegateNL.id)]);

      // Prepare the agenda; delegates do not see it yet.
      await page.goto(url);
      await expect(page.getByText('This event has no agenda.')).toBeVisible();
      await assertWcagAA(page, 'An event without an agenda');
      await page.getByRole('button', { name: 'Create agenda' }).click();
      for (const title of ['Budget 2027', 'Opening']) {
        await page.getByRole('button', { name: 'New item' }).click();
        const form = page.getByRole('dialog', { name: 'New item' });
        await form.getByLabel('Title').fill(title);
        await form.getByLabel('Planned minutes').fill('30');
        await form.getByRole('button', { name: 'Save changes' }).click();
        await expect(page.getByRole('textbox', { name: `Title: ${title}` })).toHaveValue(title);
      }
      // The table itself has the fields, and saves what somebody typed when they leave one.
      const minutes = page.getByRole('spinbutton', { name: 'Planned minutes: Opening' });
      await minutes.fill('20');
      await minutes.press('Enter');
      await assertWcagAA(page, 'Editing the agenda');
      await page.getByRole('button', { name: 'Done editing' }).click();
      await expect(page.getByText('20 min', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'More actions: Opening' }).click();
      await page.getByRole('button', { name: 'Move up', exact: true }).click();
      await expect(page.getByRole('main').getByRole('listitem').first()).toContainText('Opening');
      await phone.goto(url);
      await expect(phone.getByText('has not been published yet')).toBeVisible();

      const draft = page.getByText('Only the team sees this draft');
      await expect(draft).toBeVisible();
      await page.getByRole('button', { name: 'Publish agenda' }).click();
      const publish = page.getByRole('dialog', { name: 'Publish agenda' });
      await publish.getByRole('radio', { name: /^Final agenda/ }).check();
      await publish.getByRole('button', { name: 'Publish', exact: true }).click();
      await expect(phone.getByRole('heading', { name: 'Budget 2027' })).toBeVisible();
      await expect(draft).toHaveCount(0);
      // For a delegate the agenda only shows.
      const main = phone.getByRole('main');
      await expect(main.getByRole('button')).toHaveCount(0);
      await expect(main.getByRole('link')).toHaveCount(0);

      // The chair leads from the agenda itself, and the other screens follow.
      const projector = await page.context().newPage();
      await projector.goto(`${e2eEnv.baseUrl}/agenda/projector?event=${event.id}`);
      await page.getByRole('button', { name: 'Start with: Opening' }).click();
      await expect(phone.locator('[aria-current="step"]')).toContainText('Opening');
      await expect(projector.getByRole('heading', { name: '1. Opening' })).toBeVisible();
      await page.getByRole('button', { name: 'Start with: Budget 2027' }).click();
      await expect(phone.locator('[aria-current="step"]')).toContainText('Budget 2027');
      await expect(projector.getByRole('heading', { name: '2. Budget 2027' })).toBeVisible();

      // An item that takes longer gets more time, and everybody sees that.
      const clock = projector.getByTestId('item-clock');
      await expect(clock).toContainText('/ 30:00');
      await page.getByRole('button', { name: 'More actions: Budget 2027' }).click();
      await page.getByRole('button', { name: '5 minutes more' }).click();
      await expect(clock).toContainText('/ 35:00');
      await assertWcagAA(page, 'The agenda during the assembly');
      await assertWcagAA(projector, 'Agenda on the projector');

      // Done, without going to another item.
      await page.getByRole('checkbox', { name: /Budget 2027/ }).click();
      await expect(projector.getByRole('heading', { name: 'Break' })).toBeVisible();
      await expect(phone.locator('[aria-current="step"]')).toHaveCount(0);
    } finally {
      await phoneContext.close();
      // An event with a published agenda cannot be deleted.
      await adminClient.post(`/api/v1/events/${event.id}/archive`, {});
    }
  });

  test('T1-F36-02: The chair explains an item with a link, and a delegate opens it on a phone @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const agenda = `/api/v1/agenda/${event.id}`;
    const url = `${e2eEnv.baseUrl}/agenda?event=${event.id}`;
    await adminClient.post(`${agenda}/items`, { title: 'Budget 2027' });
    await adminClient.put(agenda, { isPublished: true });
    const phoneContext = await browser.newContext({ viewport: PHONE });
    try {
      const phone = await phoneContext.newPage();
      await Promise.all([loginAs(page, PERSONAS.admin.id), loginAs(phone, PERSONAS.delegateNL.id)]);
      await Promise.all([page.goto(url), phone.goto(url)]);
      await expect(phone.getByRole('heading', { name: 'Budget 2027' })).toBeVisible();
      const phoneItem = phone.getByRole('link', { name: 'Budget 2027', exact: true });
      const phoneDetails = phone.getByRole('dialog', { name: 'Budget 2027' });
      // Without a topic or a text, there is nothing to open.
      await expect(phoneItem).toHaveCount(0);

      await page.getByRole('link', { name: 'Budget 2027', exact: true }).click();
      await page.getByRole('button', { name: 'Write an explanation: Budget 2027' }).click();
      const editor = page.getByRole('textbox', { name: 'Explanation and links' });
      await editor.fill('The travel fund grows. ');
      await page.getByRole('button', { name: 'Link', exact: true }).click();
      await page.getByLabel('Web address').fill('https://example.org/budget');
      await page.getByRole('dialog').last().getByRole('button', { name: 'Confirm' }).click();
      await assertWcagAA(page, 'Writing the explanation of an agenda item');
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(
        page.getByRole('button', { name: 'Change the explanation: Budget 2027' }),
      ).toBeVisible();

      // Nobody reloads the phone. A delegate only reads there.
      await phoneItem.press('Enter');
      await expect(phone).toHaveURL(/[?&]item=/);
      await expect(phoneDetails.getByRole('button')).toHaveCount(1);
      await expect(phone.getByText('The travel fund grows.')).toBeVisible();
      await expect(phone.getByRole('link', { name: 'https://example.org/budget' })).toHaveAttribute(
        'href',
        'https://example.org/budget',
      );
      await assertWcagAA(phone, 'An opened agenda item on a phone');

      // Each day has a button.
      for (const [title, day] of [
        ['Second day', '02'],
        ['First day again', '01'],
      ])
        await adminClient.post(`${agenda}/items`, {
          title,
          startsAt: `2027-05-${day}T09:00:00.000Z`,
        });
      await page
        .getByRole('dialog', { name: 'Budget 2027' })
        .getByRole('button', { name: 'Close dialog' })
        .click();
      const days = page.getByRole('group', { name: 'Day', exact: true });
      const shownDay = days.locator('[aria-pressed="true"]');
      await expect(days.getByRole('button')).toHaveCount(2);
      await expect(shownDay).toContainText('1');
      const moved = page.getByRole('listitem').filter({ hasText: 'Budget 2027' });

      // The actions for an item remain reachable in its details.
      await days.getByRole('button').last().click();
      await expect(shownDay).toContainText('2');
      await expect(moved).toHaveCount(0);
      await page.getByRole('link', { name: 'Second day' }).click();
      const remove = page.getByRole('button', { name: 'Delete: Second day' });
      await expect(remove).toBeInViewport({ ratio: 1 });
      await assertWcagAA(page, 'The details of an agenda item');
      await remove.click();
      const confirmation = page.getByRole('dialog');
      await expect(confirmation).toHaveCount(1);
      await confirmation.getByRole('button', { name: 'Cancel' }).click();
      await page
        .getByRole('dialog', { name: 'Second day' })
        .getByRole('button', { name: 'Close dialog' })
        .click();

      // An opened item stays open when it moves to another day, and the screen goes with it.
      await days.getByRole('button').first().click();
      await page.getByRole('link', { name: 'Budget 2027', exact: true }).click();
      const details = page.getByRole('dialog', { name: 'Budget 2027' });
      const rows = page.locator('main li[id^="item-"]');
      const moveDown = details.getByRole('button', { name: 'Move down: Budget 2027' });
      await moveDown.click();
      await expect(rows).toContainText(['First day again', 'Budget 2027']);
      await moveDown.click();
      await expect(rows).toContainText(['Second day', 'Budget 2027']);
      await expect(details).toBeVisible();
      await details.getByRole('button', { name: 'Close dialog' }).click();
      await expect(days.getByRole('button').last()).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('link', { name: 'Budget 2027', exact: true })).toBeFocused();
      await assertWcagAA(page, 'An agenda of several days');
      await expect(phoneDetails).toBeVisible();
      await phone.keyboard.press('Escape');
      await expect(phoneDetails).toHaveCount(0);
      await expect(phone).not.toHaveURL(/[?&]item=/);
      await expect(phoneItem).toBeFocused();
    } finally {
      await phoneContext.close();
      const { body: left } = await adminClient.get<{ items: { id: string }[] }>(
        `/api/v1/agenda?eventId=${event.id}`,
      );
      for (const { id } of left.items) await adminClient.delete(`/api/v1/agenda/items/${id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });

  test('T1-F36-03: The chair hears that members see the agenda of another event first @ui', async ({
    adminClient,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const other = { ...event, id: 'other', name: 'Spring Assembly' };
    await adminClient.put(`/api/v1/agenda/${event.id}`, { isPublished: true });
    await page.route('**/api/v1/events', (route) =>
      route.fulfill({ json: { events: [event, other], currentEventId: other.id } }),
    );
    await loginAs(page, PERSONAS.admin.id);
    await page.goto(`${e2eEnv.baseUrl}/agenda?event=${event.id}`);
    await expect(page.getByText('see Spring Assembly first')).toBeVisible();
  });
});
