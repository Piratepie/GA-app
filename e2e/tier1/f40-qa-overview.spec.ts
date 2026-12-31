import { readFile } from 'node:fs/promises';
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

test.describe('Tier 1 — F40: Overview of the Q&A', () => {
  test('T1-F40-01: A delegate reads, filters and prints all questions and answers on one page @m4 @ui @wcag', async ({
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
    try {
      const asked = await delegate.post<{ id: string }>(`/api/v1/topics/${budget.id}/questions`, {
        summary: `Why does the ${runId} membership fee increase?`,
      });
      await adminClient.post(`/api/v1/topics/${budget.id}/questions/${asked.body.id}/answers`, {
        text: 'Because the costs went up.',
      });
      await delegate.post(`/api/v1/topics/${candidate.id}/questions`, {
        summary: 'What drives you?',
      });

      await page.setViewportSize(PHONE);
      await loginAs(page, PERSONAS.delegateNL.id);

      // Everything on one page
      await page.goto(`${e2eEnv.baseUrl}/topics`);
      await page.getByRole('button', { name: 'More actions', exact: true }).click();
      await page.getByRole('link', { name: 'All questions and answers' }).click();
      await page.getByRole('button', { name: 'Filters', exact: true }).click();
      const filters = page.getByRole('dialog', { name: 'Filters' });
      const closeFilters = filters.getByRole('button', { name: 'Close', exact: true });
      await filters.getByLabel('Event').selectOption(event.id);
      await closeFilters.click();
      await expect(page.getByText('2 questions in 2 topics. 1 answered.')).toBeVisible();
      await expect(page.getByText('Because the costs went up.')).toBeVisible();
      await expect(page.getByText('Not answered yet.')).toBeVisible();
      await assertWcagAA(page, 'Overview of the Q&A on a phone');
      const overflow = () =>
        page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(await overflow()).toBeLessThanOrEqual(0);

      await page.getByRole('button', { name: 'Filters (1)', exact: true }).click();
      await filters.getByLabel('Show', { exact: true }).selectOption('open');
      await closeFilters.click();
      await expect(page.getByText('Because the costs went up.')).toHaveCount(0);
      await page.getByRole('button', { name: 'Filters (2)', exact: true }).click();
      await filters.getByLabel('Show', { exact: true }).selectOption('');
      await closeFilters.click();

      await page.getByRole('button', { name: 'More actions', exact: true }).click();
      const [file] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Download as Markdown' }).click(),
      ]);
      expect(file.suggestedFilename()).toBe('All questions and answers.md');
      const markdown = await readFile(await file.path(), 'utf8');
      expect(markdown).toContain(`## Budget ${runId.replaceAll('_', '\\_')}`);
      expect(markdown).toContain('> Because the costs went up.');

      await page.emulateMedia({ media: 'print' });
      await expect(page.getByRole('navigation')).toHaveCount(0);
      await expect(page.getByRole('button')).toHaveCount(0);
      await expect(page.getByText('Because the costs went up.')).toBeVisible();
      await page.emulateMedia({ media: null });

      // A question links to itself on its topic, past the long description
      await page.getByRole('link', { name: /membership fee increase/ }).click();
      await expect(page.getByRole('heading', { name: 'The question you opened' })).toBeInViewport();
      await expect(page.getByText('Because the costs went up.')).toBeVisible();
      await page.getByRole('link', { name: 'Show all questions of this topic' }).click();
      await expect(page.getByRole('button', { name: 'Ask a question' })).toBeVisible();
    } finally {
      for (const { id } of [budget, candidate]) {
        await adminClient.delete(`/api/v1/topics/${id}`);
      }
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
