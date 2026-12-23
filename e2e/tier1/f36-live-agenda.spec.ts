import {
  assertWcagAA,
  createEvent,
  e2eEnv,
  expect,
  loginViaCasUI,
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
      await Promise.all([
        loginViaCasUI(page, PERSONAS.admin.id),
        loginViaCasUI(phone, PERSONAS.delegateNL.id),
      ]);

      // Prepare the agenda; delegates do not see it yet.
      await page.goto(url);
      for (const title of ['Budget 2027', 'Opening']) {
        await page.getByRole('button', { name: 'New item' }).click();
        await page.getByLabel('Title').fill(title);
        await page.getByLabel('Planned minutes').fill('30');
        await page.getByRole('button', { name: 'Save changes' }).click();
        await expect(page.getByRole('heading', { name: title })).toBeVisible();
      }
      await page.getByRole('listitem').filter({ hasText: 'Opening' }).locator('summary').click();
      await page.getByRole('button', { name: 'Move up: Opening' }).click();
      await expect(page.getByRole('listitem').first()).toContainText('Opening');
      await phone.goto(url);
      await expect(phone.getByText('has not been published yet')).toBeVisible();

      await expect(page.getByText('Only you can see this agenda.')).toBeVisible();
      await page.getByRole('button', { name: 'Publish the agenda' }).click();
      await expect(phone.getByRole('heading', { name: 'Budget 2027' })).toBeVisible();
      await expect(page.getByText('Only you can see this agenda.')).toHaveCount(0);

      // From here on both are on the page of what happens now.
      await page.getByRole('link', { name: 'Go to Now' }).click();
      await page.getByRole('button', { name: 'Start with: Opening' }).click();
      await expect(phone.getByText('Now: 1. Opening')).toBeVisible();
      await phone.getByRole('link', { name: 'Go to Now' }).click();
      await expect(phone.getByRole('heading', { name: 'Opening' })).toBeVisible();
      await page.getByRole('button', { name: 'Next item: Budget 2027' }).click();

      // The delegate gets in line behind somebody who was added by the chair.
      await page.getByText('List settings').click();
      await page.getByLabel('Add somebody by name').fill('Guest speaker');
      await page.getByRole('button', { name: 'Add', exact: true }).click();
      await expect(phone.getByText('1 person waiting')).toBeVisible();
      await phone.getByRole('button', { name: 'Ask for the floor' }).click();
      await expect(phone.getByText('You are number 2')).toBeVisible();
      await assertWcagAA(phone, 'Now page on a phone');

      await page.getByLabel('Speaking time').selectOption('60');
      await page.getByRole('button', { name: 'Give the floor to Guest speaker' }).click();
      await expect(phone.getByText('You are number 1')).toBeVisible();
      await expect(phone.getByText(/0:\d\d left/)).toBeVisible();
      await assertWcagAA(page, 'Now page for the chair');

      const projector = await page.context().newPage();
      await projector.goto(`${e2eEnv.baseUrl}/agenda/projector?event=${event.id}`);
      await expect(projector.getByRole('heading', { name: '2. Budget 2027' })).toBeVisible();
      await expect(projector.getByText('Guest speaker')).toBeVisible();
      await expect(projector.getByText('1 person waiting')).toBeVisible();
      await assertWcagAA(projector, 'Agenda on the projector');

      // A closed list stops new speakers, but not somebody who was named.
      await phone.getByRole('button', { name: 'Take back my request' }).click();
      await page.getByRole('switch', { name: 'People can still join' }).click();
      await expect(phone.getByRole('button', { name: 'Ask for the floor' })).toBeDisabled();
      await phone.getByText('Respond to somebody').click();
      await phone.getByRole('button', { name: 'I was named and want to respond' }).click();
      await expect(phone.getByText('You are number 1')).toBeVisible();

      await page.getByRole('button', { name: 'More actions' }).click();
      await page.getByRole('button', { name: 'Finish item and take a break' }).click();
      await expect(projector.getByRole('heading', { name: 'Break' })).toBeVisible();
      await expect(phone.getByRole('button', { name: 'Ask for the floor' })).toHaveCount(0);
    } finally {
      await phoneContext.close();
      const { body } = await adminClient.get<{ items: { id: string }[] }>(
        `/api/v1/agenda?eventId=${event.id}`,
      );
      for (const { id } of body.items) await adminClient.delete(`/api/v1/agenda/items/${id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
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
    const { body } = await adminClient.post<{ items: { id: string }[] }>(`${agenda}/items`, {
      title: 'Budget 2027',
    });
    const itemId = body.items[0]?.id;
    await adminClient.put(agenda, { isPublished: true });
    const phoneContext = await browser.newContext({ viewport: PHONE });
    try {
      const phone = await phoneContext.newPage();
      await Promise.all([
        loginViaCasUI(page, PERSONAS.admin.id),
        loginViaCasUI(phone, PERSONAS.delegateNL.id),
      ]);
      await Promise.all([page.goto(url), phone.goto(url)]);
      await expect(phone.getByRole('heading', { name: 'Budget 2027' })).toBeVisible();
      await phone.getByText('Budget 2027').click();
      await expect(phone.getByRole('button', { name: 'Copy link: Budget 2027' })).toBeVisible();
      await expect(phone.getByRole('button', { name: /explanation/ })).toHaveCount(0);

      await page.getByRole('main').locator('summary').click();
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
    } finally {
      await phoneContext.close();
      await adminClient.delete(`/api/v1/agenda/items/${itemId}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
