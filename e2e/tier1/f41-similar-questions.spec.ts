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

const PHONE = { width: 360, height: 740 };

test.describe('Tier 1 — F41: Similar questions', () => {
  test('T1-F41-01: A delegate finds an existing answer while asking in either Q&A @m4 @ui @wcag', async ({
    adminClient,
    clientAs,
    page,
  }) => {
    const runId = uniqueRunId('qa');
    const [category, event, delegate] = await Promise.all([
      createCategory(adminClient),
      createEvent(adminClient),
      clientAs('delegateNL'),
    ]);
    const base = {
      categoryId: category.id,
      eventId: event.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    };
    const budget = await createTopic(adminClient, {
      ...base,
      type: 'STANDARD',
      name: `Budget ${runId}`,
      content: '<p>Read this first.</p>'.repeat(40),
    });
    const candidate = await createTopic(adminClient, {
      ...base,
      type: 'STANDARD',
      name: `Candidate ${runId}`,
    });
    const live = await createTopic(adminClient, {
      ...base,
      type: 'LIVE',
      name: `Plenary ${runId}`,
    });
    try {
      await adminClient.post(`/api/v1/topics/${live.id}/open`);
      const asked = await delegate.post<{ id: string }>(`/api/v1/topics/${budget.id}/posts`, {
        kind: 'QUESTION',
        summary: `Why does the ${runId} membership fee increase?`,
      });
      await adminClient.post(`/api/v1/topics/${budget.id}/posts`, {
        kind: 'ANSWER',
        parentId: asked.body.id,
        text: 'Because the costs went up.',
      });

      await page.setViewportSize(PHONE);
      await loginAs(page, PERSONAS.delegateNL.id);

      const overflow = () =>
        page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

      // The same question again, in the preparatory and in the live Q&A
      for (const path of [candidate.id, live.id]) {
        await page.goto(`${e2eEnv.baseUrl}/topics/${path}`);
        await page.getByRole('button', { name: 'Ask a question' }).click();
        const question = page.getByLabel('Your question in short');
        await question.fill(`${runId} fees for members`);
        await expect(page.getByText('1 similar question was already asked')).toBeVisible();
        await expect(page.getByText('Because the costs went up.')).toBeVisible();
        expect(await overflow()).toBeLessThanOrEqual(0);
        await assertWcagAA(page, `Similar questions in ${path}`);

        const [opened] = await Promise.all([
          page.waitForEvent('popup'),
          page.getByRole('link', { name: /membership fee increase/ }).click(),
        ]);
        await expect(
          opened.getByRole('heading', { name: /membership fee increase/ }),
        ).toBeInViewport();
        await expect(opened.getByText('Because the costs went up.')).toBeVisible();
        await opened.close();
        await expect(question).toHaveValue(`${runId} fees for members`);

        await question.fill('Something else entirely');
        await expect(page.getByText('similar question')).toHaveCount(0);
      }
    } finally {
      for (const { id } of [budget, candidate, live]) {
        await adminClient.delete(`/api/v1/topics/${id}`);
      }
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
