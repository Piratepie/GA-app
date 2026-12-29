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
  test('T1-F36-01: The chair leads the plenary, delegates ask for the floor on their phone, and every screen follows @ui @wcag', async ({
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
      for (const title of ['Budget 2027', 'Opening']) {
        await page.getByRole('button', { name: 'New item' }).click();
        await page.getByLabel('Title').fill(title);
        await page.getByLabel('Planned minutes').fill('30');
        await page.getByRole('button', { name: 'Save changes' }).click();
        await expect(page.getByRole('heading', { name: title })).toBeVisible();
      }
      await page.getByRole('link', { name: 'Opening' }).click();
      const opening = page.getByRole('dialog', { name: 'Opening' });
      await opening.getByRole('button', { name: 'Move up: Opening' }).click();
      await opening.getByRole('button', { name: 'Close dialog' }).click();
      await expect(page.getByRole('main').getByRole('listitem').first()).toContainText('Opening');
      await phone.goto(url);
      await expect(phone.getByText('has not been published yet')).toBeVisible();

      await expect(page.getByText('Only you can see this agenda.')).toBeVisible();
      await page.getByRole('button', { name: 'More actions', exact: true }).click();
      await page.getByRole('button', { name: 'Publish the final agenda' }).click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Publish the final agenda' })
        .click();
      await expect(phone.getByRole('heading', { name: 'Budget 2027' })).toBeVisible();
      await expect(page.getByText('Only you can see this agenda.')).toHaveCount(0);

      // From here on both are on the page of what happens now.
      await page.getByRole('link', { name: 'Go to Now' }).click();
      await page.getByRole('button', { name: 'Start with: Opening' }).click();
      await expect(phone.getByText('Now: Opening')).toBeVisible();
      await phone.getByRole('link', { name: 'Go to Now' }).click();
      await expect(phone.getByRole('heading', { name: 'Opening' })).toBeVisible();
      await page.getByRole('button', { name: 'Next item: Budget 2027' }).click();

      // The delegate gets in line behind somebody who was added by the chair.
      const settings = page.getByRole('dialog', { name: 'List settings' });
      await page.getByRole('button', { name: 'List settings' }).click();
      await settings.getByLabel('Add somebody by name').fill('Guest speaker');
      await settings.getByRole('button', { name: 'Add', exact: true }).click();
      await settings.getByLabel('Speaking time').selectOption('60');
      await settings.getByRole('button', { name: 'Close dialog' }).click();
      await expect(phone.getByText('1 request to speak')).toBeVisible();
      await phone.getByRole('button', { name: 'Ask for the floor' }).click();
      const subject = phone.getByLabel('What do you want to speak about?');
      await expect(phone.getByRole('button', { name: 'Join the list' })).toBeDisabled();
      await phone.getByRole('radio', { name: 'Ask a question' }).check();
      await subject.fill('Travel costs');
      await phone.getByRole('tab', { name: 'More context' }).click();
      await phone.getByLabel('More context (optional)').fill('Is the amount still enough?');
      await phone.getByRole('tab', { name: 'Basics' }).click();
      await expect(subject).toHaveValue('Travel costs');
      await assertWcagAA(phone, 'Joining the list on a phone');
      await phone.getByRole('button', { name: 'Join the list' }).click();
      await expect(phone.getByText('You are number 2')).toBeVisible();
      await assertWcagAA(phone, 'Now page on a phone');

      // Everybody sees the title; the context is only shown on request.
      const context = page.getByText('Is the amount still enough?');
      await expect(page.getByText('Question: Travel costs')).toBeVisible();
      await expect(context).toBeHidden();
      await page.getByRole('button', { name: 'More context: Travel costs' }).click();
      const speakerContext = page.getByRole('dialog', { name: 'Travel costs' });
      await expect(speakerContext.getByText('Is the amount still enough?')).toBeVisible();
      await speakerContext.getByRole('button', { name: 'Close dialog' }).click();
      await page.getByRole('button', { name: 'Give the floor to Guest speaker' }).click();
      await expect(phone.getByText('You are number 1')).toBeVisible();
      await expect(phone.getByText(/0:\d\d left/)).toBeVisible();
      await assertWcagAA(page, 'Now page for the chair');

      const projector = await page.context().newPage();
      await projector.goto(`${e2eEnv.baseUrl}/agenda/projector?event=${event.id}`);
      await expect(projector.getByRole('heading', { name: '2. Budget 2027' })).toBeVisible();
      await expect(projector.getByText('Guest speaker')).toBeVisible();
      await expect(projector.getByText('1 request to speak')).toBeVisible();
      await expect(projector.getByText('Is the amount still enough?')).toBeHidden();
      await assertWcagAA(projector, 'Agenda on the projector');

      // Whoever has to answer can read along, without anybody opening it.
      await page
        .getByRole('button', { name: `Give the floor to ${PERSONAS.delegateNL.firstName}` })
        .first()
        .click();
      for (const screen of [projector, phone, page]) {
        await expect(screen.getByText('Is the amount still enough?')).toBeVisible();
      }
      await assertWcagAA(projector, 'The context on the projector');

      // The longest context, with a link and many line breaks, still fits on a small projector.
      const link = `https://example.org/${'budget'.repeat(20)}`;
      const words = `${link}${'\n'.repeat(40)}${'Is it still enough? '.repeat(30)}`;
      const longest = `${words.slice(0, 596)} end`;
      const { body: asked } = await adminClient.post<{ waiting: { id: string }[] }>(
        `/api/v1/agenda/${event.id}/speakers`,
        { name: 'Long speaker', title: 'A long question', context: longest },
      );
      await adminClient.post(`/api/v1/agenda/${event.id}/speakers/${asked.waiting[0]?.id}/call`);
      await projector.setViewportSize({ width: 1366, height: 768 });
      await expect(projector.getByText(link)).toBeInViewport({ ratio: 1 });
      const tooWide = () =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth;
      expect(await projector.evaluate(tooWide)).toBeLessThanOrEqual(0);

      await phone.getByRole('button', { name: 'Ask for the floor' }).click();
      await phone.getByRole('radio', { name: 'Start a discussion' }).check();
      await subject.fill('One more thing');
      await phone.getByRole('button', { name: 'Join the list' }).click();
      await expect(phone.getByText('You are number 1')).toBeVisible();

      // One question per turn: a second one gets its own place, and can be taken back alone.
      await phone.getByRole('button', { name: 'Ask for the floor again' }).click();
      await phone.getByRole('radio', { name: 'Ask a question' }).check();
      await subject.fill('A second question');
      await phone.getByRole('button', { name: 'Join the list' }).click();
      await expect(phone.getByText('You are number 1 and 2')).toBeVisible();
      await assertWcagAA(phone, 'Two requests of one person on a phone');
      await phone.getByRole('button', { name: 'Take back my request: A second question' }).click();
      await expect(phone.getByText('You are number 1 on')).toBeVisible();

      // A closed list stops new speakers, but not somebody who was named.
      await phone.getByRole('button', { name: 'Take back my request' }).click();
      await page.getByRole('button', { name: 'List settings' }).click();
      await settings.getByRole('switch', { name: 'People can still join' }).click();
      await settings.getByRole('button', { name: 'Close dialog' }).click();
      await expect(phone.getByRole('button', { name: 'Ask for the floor' })).toBeDisabled();
      await phone.getByRole('button', { name: 'More actions', exact: true }).click();
      await phone.getByRole('button', { name: 'I was named and want to respond' }).click();
      await expect(phone.getByText('You are number 1')).toBeVisible();

      await page.getByRole('button', { name: 'More actions', exact: true }).click();
      await page.getByRole('button', { name: 'Finish item and take a break' }).click();
      await expect(projector.getByRole('heading', { name: 'Break' })).toBeVisible();
      await expect(phone.getByRole('button', { name: 'Ask for the floor' })).toHaveCount(0);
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
      await phoneItem.press('Enter');
      await expect(phone).toHaveURL(/[?&]item=/);
      await expect(
        phoneDetails.getByRole('button', { name: 'Copy link: Budget 2027' }),
      ).toBeVisible();
      await expect(phone.getByRole('button', { name: /explanation/ })).toHaveCount(0);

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

      // Nobody reloads the phone, where the item is still open.
      await expect(phone.getByText('The travel fund grows.')).toBeVisible();
      await expect(phone.getByRole('link', { name: 'https://example.org/budget' })).toHaveAttribute(
        'href',
        'https://example.org/budget',
      );
      await assertWcagAA(phone, 'An opened agenda item on a phone');

      // Each day has a tab and a heading.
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
      const dayHeading = page.getByRole('heading', { name: /2027$/, level: 2 });
      await expect(page.getByRole('tab')).toHaveCount(2);
      await expect(dayHeading).toContainText('1');
      const moved = page.getByRole('listitem').filter({ hasText: 'Budget 2027' });

      // The actions for an item remain reachable in its details.
      await page.getByRole('tab').last().click();
      await expect(dayHeading).toContainText('2');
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
      await page.getByRole('tab').first().click();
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
      await expect(page.getByRole('tab').last()).toHaveAttribute('aria-selected', 'true');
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
