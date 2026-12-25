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
      await page.getByLabel('Visibility').selectOption('now');
      await page.getByLabel('Opens automatically at').fill(TOMORROW_NOON);
      await assertWcagAA(page, 'Topic form with a planned opening');
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(page.getByText(/Opens for questions on/)).toBeVisible();

      const nl = await member.newPage();
      await loginViaCasUI(nl, PERSONAS.delegateNL.id);
      await nl.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/standard`);
      await expect(nl.getByText(/Opens for questions on/)).toBeVisible();
      await expect(nl.getByText('Not open yet')).toBeVisible();
      await expect(nl.getByLabel('Your question in short')).toHaveCount(0);

      // The team can always open it earlier, and the open page follows
      await page.getByRole('button', { name: 'Open topic' }).click();
      await expect(nl.getByLabel('Your question in short')).toBeVisible();
      await expect(nl.getByText('Not open yet')).toHaveCount(0);
    } finally {
      await member.close();
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
