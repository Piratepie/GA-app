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
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F60: Asking a question starts with one field', () => {
  test('T1-F60-01: The other fields appear once somebody writes, and an appreciation has its text at once @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const runId = uniqueRunId('short');
    const [category, event] = await Promise.all([
      createCategory(adminClient),
      createEvent(adminClient),
    ]);
    const topic = {
      categoryId: category.id,
      eventId: event.id,
      publishedSince: new Date().toISOString(),
    };
    const standard = await createTopic(adminClient, {
      ...topic,
      type: 'STANDARD',
      name: `Written ${runId}`,
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const live = await createTopic(adminClient, {
      ...topic,
      type: 'LIVE',
      name: `Live ${runId}`,
      appreciations: true,
      mustBeSigned: false,
    });
    try {
      expect((await adminClient.post(`/api/v1/topics/${live.id}/open`)).status).toBe(200);
      await loginAs(page, PERSONAS.delegateNL.id);
      const summary = page.getByLabel('Your question in short');
      const explanation = page.getByLabel('More details (optional)');

      await page.goto(`${e2eEnv.baseUrl}/topics/${standard.id}`);
      await page.getByRole('button', { name: 'Ask a question' }).click();
      await expect(summary).toBeVisible();
      await expect(page.getByRole('button', { name: 'Save draft' })).toBeDisabled();
      await summary.fill('How much time does it take?');
      // The next field is where the keyboard goes next
      await summary.press('Tab');
      await expect(explanation).toBeFocused();
      await expect(page.getByRole('button', { name: 'Save draft' })).toBeEnabled();
      await assertWcagAA(page, 'Question form with its details');
      // It can wait, and the next time the form has it again
      await page.getByRole('button', { name: 'Save draft' }).click();
      await expect(summary).toHaveCount(0);
      await page.getByRole('button', { name: 'Ask a question' }).click();
      await expect(summary).toHaveValue('How much time does it take?');

      await page.goto(`${e2eEnv.baseUrl}/topics/${live.id}`);
      await page.getByRole('button', { name: 'Ask a question' }).click();
      await expect(summary).toBeFocused();
      await expect(explanation).toBeVisible();
      await assertWcagAA(page, 'Question form of a live topic');
      // Whether a name is shown must be clear before somebody starts to write
      await expect(page.getByText('Everybody sees your name with it.')).toBeVisible();
      await summary.fill('Why does it cost more?');
      // What somebody wrote is not lost by accident
      await page.getByRole('button', { name: 'Cancel' }).click();
      await page.getByRole('button', { name: 'Throw away' }).click();
      await expect(summary).toHaveCount(0);
      await page.getByRole('button', { name: 'Write an appreciation' }).click();
      await expect(page.getByLabel('Your appreciation')).toBeVisible();
      await expect(page.getByRole('switch', { name: 'Post without my name' })).toBeVisible();
      await assertWcagAA(page, 'Appreciation form of a live topic');
    } finally {
      for (const { id } of [standard, live]) await adminClient.delete(`/api/v1/topics/${id}`);
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
