import {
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

// Who may do what, and when, is tested on the server: apps/api/tests/integration/topics
test.describe('Tier 1 — F23: Questions in the room', () => {
  test('T1-F23-01: What somebody writes on a phone is on the screen of others at once @m3 @ui @sse', async ({
    adminClient,
    browser,
  }) => {
    const runId = uniqueRunId('live');
    const [category, event] = [await createCategory(adminClient), await createEvent(adminClient)];
    const topic = await createTopic(adminClient, {
      type: 'LIVE',
      name: `Plenary ${runId}`,
      categoryId: category.id,
      eventId: event.id,
      publishedSince: new Date().toISOString(),
      mustBeSigned: false,
      appreciations: true,
    });
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const laptop = await browser.newContext();
    try {
      const [nora, marco] = [await phone.newPage(), await laptop.newPage()];
      await loginAs(nora, PERSONAS.delegateNL.id);
      await loginAs(marco, PERSONAS.delegateIT.id);
      for (const page of [nora, marco]) await page.goto(`${e2eEnv.baseUrl}/topics/${topic.id}`);
      const ask = nora.getByRole('button', { name: 'Ask a question' });
      await expect(nora.getByText('Closed', { exact: true })).toBeVisible();
      await expect(ask).toHaveCount(0);

      // Nobody reloads the page from here on
      expect((await adminClient.post(`/api/v1/topics/${topic.id}/open`)).status).toBe(200);
      await ask.click();
      await nora.getByLabel('Your question in short').fill(`Why more? ${runId}`);
      await nora.getByRole('button', { name: 'Post question' }).click();
      const question = marco.getByRole('listitem').filter({ hasText: `Why more? ${runId}` });
      await expect(question).toBeVisible({ timeout: 2_000 });
      await expect(question).toContainText(PERSONAS.delegateNL.firstName);

      // A phone shows one list at a time
      await nora.getByRole('tab', { name: 'Appreciations' }).click();
      await nora.getByRole('button', { name: 'Write an appreciation' }).click();
      await nora.getByLabel('Your appreciation').fill(`Well done ${runId}`);
      await nora.getByRole('switch', { name: 'Post without my name' }).click();
      await nora.getByRole('button', { name: 'Send appreciation' }).click();
      const thanks = marco.getByRole('listitem').filter({ hasText: `Well done ${runId}` });
      await expect(thanks).toContainText('Anonymous', { timeout: 2_000 });
      await expect(thanks).not.toContainText(PERSONAS.delegateNL.firstName);

      expect((await adminClient.post(`/api/v1/topics/${topic.id}/close`)).status).toBe(200);
      await nora.getByRole('tab', { name: 'Questions' }).click();
      await expect(ask).toHaveCount(0);
    } finally {
      await phone.close();
      await laptop.close();
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
