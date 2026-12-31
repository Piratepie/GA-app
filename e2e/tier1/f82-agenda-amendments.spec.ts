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

test.describe('Tier 1 — F82: Procedural questions on the agenda', () => {
  test('T1-F82-01: A national board asks one on a phone, and the chair answers it @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const agenda = `/api/v1/agenda/${event.id}`;
    await adminClient.post(`${agenda}/items`, { title: 'Budget 2027' });
    await adminClient.post(`${agenda}/publications`, { stage: 'PROVISIONAL' });
    const phoneContext = await browser.newContext({ viewport: PHONE });
    try {
      const phone = await phoneContext.newPage();
      const url = `${e2eEnv.baseUrl}/agenda?event=${event.id}`;
      await Promise.all([loginAs(page, PERSONAS.admin.id), loginAs(phone, PERSONAS.repES.id)]);
      await Promise.all([page.goto(url), phone.goto(url)]);

      await phone.getByRole('button', { name: 'Procedural', exact: true }).click();
      const form = phone.getByRole('dialog');
      // From the agenda it is about changing that, unless somebody chooses an item.
      await expect(form.getByLabel('What do you want to change, and why?')).toBeVisible();
      await form.getByLabel('What is it about?').selectOption({ label: '1. Budget 2027' });
      await form.getByLabel('What do you want to ask?').fill('Plan one hour for this');
      await assertWcagAA(phone, 'Proposing an amendment on a phone');
      await form.getByRole('button', { name: 'Send the question' }).click();
      await expect(form).toHaveCount(0);

      // The chair does not reload the page.
      await page.getByRole('tab', { name: /^Procedural/ }).click();
      const amendments = page.getByRole('region', { name: 'Procedural' });
      await expect(amendments.getByRole('listitem')).toContainText('Plan one hour for this');
      await expect(amendments.getByRole('listitem')).toContainText('Waiting');

      // The final agenda does not go out with an open amendment by accident.
      const dialog = page.getByRole('dialog');
      await page.getByRole('button', { name: 'Publish final agenda' }).click();
      await expect(dialog).toContainText('One procedural question has no answer yet.');
      await dialog.getByRole('button', { name: 'Cancel' }).click();

      await amendments.getByRole('button', { name: /^Answer the question of/ }).click();
      await expect(dialog.getByRole('button', { name: 'Decline' })).toBeDisabled();
      await dialog.getByLabel('Your answer').fill('There is no time left');
      await assertWcagAA(page, 'Answering an amendment');
      await dialog.getByRole('button', { name: 'Decline' }).click();
      await expect(dialog).toHaveCount(0);

      // The phone went to the questions by itself after sending one.
      const own = phone.getByRole('region', { name: 'Procedural' });
      await expect(own.getByText('Answer of the team: There is no time left')).toBeVisible();
      await expect(own.getByRole('button', { name: 'Withdraw my question' })).toHaveCount(0);
      await assertWcagAA(phone, 'The amendments on a phone');
    } finally {
      await phoneContext.close();
      // An event with a published agenda cannot be deleted.
      await adminClient.post(`/api/v1/events/${event.id}/archive`, {});
    }
  });
});
