import {
  assertWcagAA,
  createCategory,
  createEvent,
  createTopic,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

/** Tomorrow, so that it is in the future in every time zone the browser can have. */
const TOMORROW_NOON = `${new Date(Date.now() + 36 * 60 * 60_000).toISOString().slice(0, 10)}T12:00`;

test.describe('Tier 1 — F64: A Q&A topic that opens by itself', () => {
  test('T1-F64-01: Members see when questions open, and can ask as soon as the topic is open @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    const runId = uniqueRunId('opens');
    const [category, event] = await Promise.all([
      createCategory(adminClient),
      createEvent(adminClient),
    ]);
    const topic = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `Planned ${runId}`,
      categoryId: category.id,
      eventId: event.id,
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const member = await browser.newContext();
    try {
      await loginViaCasUI(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/edit`);
      await page.getByRole('tab', { name: 'Publishing and access' }).click();
      await page.getByLabel('Visibility').selectOption('now');
      await page.getByLabel('Opens automatically at').fill(TOMORROW_NOON);
      await assertWcagAA(page, 'Topic form with a planned opening');
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(page.getByText(/Opens for questions on/)).toBeVisible();

      const nl = await member.newPage();
      await loginViaCasUI(nl, PERSONAS.delegateNL.id);
      await nl.goto(`${e2eEnv.baseUrl}/topics/${topic.id}`);
      await expect(nl.getByText(/Opens for questions on/)).toBeVisible();
      await expect(nl.getByText('Not open yet')).toBeVisible();
      await expect(nl.getByRole('button', { name: 'Ask a question' })).toHaveCount(0);

      // The team can always open it earlier, and the open page follows
      const oldForm = await page.context().newPage();
      await oldForm.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/edit`);
      await expect(oldForm.getByLabel('Opens automatically at')).toHaveValue(TOMORROW_NOON);
      await page.getByRole('button', { name: 'More actions: Manage topic' }).click();
      await assertWcagAA(page, 'A topic with the buttons to manage it');
      await page.getByRole('button', { name: 'Open topic' }).click();
      await expect(nl.getByRole('button', { name: 'Ask a question' })).toBeVisible();
      await expect(nl.getByText('Not open yet')).toHaveCount(0);

      // Saving a form from before that does not close it again
      await oldForm.getByLabel('Name', { exact: true }).fill(`Renamed ${runId}`);
      await oldForm.getByRole('button', { name: 'Save changes' }).click();
      await expect(oldForm.getByRole('heading', { name: `Renamed ${runId}` })).toBeVisible();
      await oldForm.getByRole('button', { name: 'More actions: Manage topic' }).click();
      await expect(oldForm.getByRole('button', { name: 'Close topic' })).toBeVisible();

      // Taking a plan away does not open the topic by surprise
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
      const plan = await adminClient.put(`/api/v1/topics/${topic.id}`, { willOpenAt: tomorrow });
      expect(plan.status).toBe(200);
      await page.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/edit`);
      await page.getByRole('tab', { name: 'Publishing and access' }).click();
      await page.getByLabel('Opens automatically at').fill('');
      const waits = page.getByRole('switch', { name: 'Keep it closed until somebody opens it' });
      await expect(waits).toBeChecked();
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(page.getByRole('button', { name: 'Open topic' })).toBeVisible();
    } finally {
      await member.close();
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
