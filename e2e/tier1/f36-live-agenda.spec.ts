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
      await page.getByRole('button', { name: 'Move up: Opening' }).click();
      await expect(page.getByRole('button', { name: 'Start with: Opening' })).toBeVisible();
      await phone.goto(url);
      await expect(phone.getByText('has not been published yet')).toBeVisible();

      await page.getByRole('switch', { name: 'Everybody can see this agenda' }).click();
      await expect(phone.getByRole('heading', { name: 'Budget 2027' })).toBeVisible();
      await page.getByRole('button', { name: 'Start with: Opening' }).click();
      await page.getByRole('button', { name: 'Next item: Budget 2027' }).click();

      // The delegate gets in line behind somebody who was added by the chair.
      await page.getByLabel('Add somebody by name').fill('Guest speaker');
      await page.getByRole('button', { name: 'Add', exact: true }).click();
      await expect(phone.getByText('1 person waiting')).toBeVisible();
      await phone.getByRole('button', { name: 'Ask for the floor' }).click();
      await expect(phone.getByText('You are number 2')).toBeVisible();
      await assertWcagAA(phone, 'Agenda on a phone');

      await page.getByLabel('Speaking time').selectOption('60');
      await page.getByRole('button', { name: 'Give the floor to Guest speaker' }).first().click();
      await expect(phone.getByText('You are number 1')).toBeVisible();
      await expect(phone.getByText(/0:\d\d left/)).toBeVisible();
      await assertWcagAA(page, 'Agenda for the chair');

      const projector = await page.context().newPage();
      await projector.goto(`${e2eEnv.baseUrl}/agenda/projector?event=${event.id}`);
      await expect(projector.getByRole('heading', { name: '2. Budget 2027' })).toBeVisible();
      await expect(projector.getByText('Guest speaker')).toBeVisible();
      await expect(projector.getByText('1 person waiting')).toBeVisible();
      await assertWcagAA(projector, 'Agenda on the projector');

      // A closed list stops new speakers, not procedural proposals.
      await phone.getByRole('button', { name: 'Take back my request' }).click();
      await page.getByRole('switch', { name: 'People can still join' }).click();
      await expect(phone.getByRole('button', { name: 'Ask for the floor' })).toBeDisabled();
      await phone.getByText('Speak before the others').click();
      await phone.getByRole('button', { name: 'I have a procedural proposal' }).click();
      await expect(phone.getByText('You are number 1')).toBeVisible();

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
});
