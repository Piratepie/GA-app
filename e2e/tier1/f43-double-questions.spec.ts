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

test.describe('Tier 1 — F43: Double questions on the live wall', () => {
  test('T1-F43-01: A scrutineer marks a double question and undoes it, and can do nothing else @m3 @ui @wcag', async ({
    adminClient,
    clientAs,
    browser,
  }) => {
    const runId = uniqueRunId('double');
    const [category, event, author] = await Promise.all([
      createCategory(adminClient),
      createEvent(adminClient),
      clientAs('delegateNL'),
    ]);
    const role = await adminClient.post<{ id: string }>('/api/v1/permission-roles', {
      name: `Reviewers ${runId}`,
      permissions: ['topics.review'],
      members: [PERSONAS.scrutineer.id],
    });
    const live = await createTopic(adminClient, {
      type: 'LIVE',
      name: `Plenary ${runId}`,
      categoryId: category.id,
      eventId: event.id,
      publishedSince: new Date().toISOString(),
    });
    const contexts = await Promise.all([
      browser.newContext({ viewport: { width: 360, height: 740 } }),
      browser.newContext(),
    ]);
    try {
      await adminClient.post(`/api/v1/topics/${live.id}/open`);
      for (const summary of ['Why does the fee go up?', 'Next venue?', 'The fee: why?']) {
        await author.post(`/api/v1/topics/${live.id}/posts`, { kind: 'QUESTION', summary });
      }
      const [scrutineer, delegate] = await Promise.all([
        contexts[0].newPage(),
        contexts[1].newPage(),
      ]);
      await Promise.all([
        loginAs(scrutineer, PERSONAS.scrutineer.id),
        loginAs(delegate, PERSONAS.delegateIT.id),
      ]);
      const card = (page: typeof delegate, summary: string) =>
        page.locator('[id^="post-"]').filter({
          has: page.getByRole('heading', { name: summary, exact: true }),
        });
      for (const page of [scrutineer, delegate]) {
        await page.goto(`${e2eEnv.baseUrl}/topics/${live.id}`);
        await expect(card(page, 'The fee: why?')).toBeVisible();
        for (const name of ['Mark as completed', 'Discuss now', 'Close topic', 'Edit']) {
          await expect(page.getByRole('main').getByRole('button', { name })).toHaveCount(0);
        }
      }
      await expect(delegate.getByRole('button', { name: 'Double question' })).toHaveCount(0);

      // The question with the same words comes first.
      await card(scrutineer, 'The fee: why?')
        .getByRole('button', { name: 'Double question' })
        .click();
      const dialog = scrutineer.getByRole('dialog');
      await expect(dialog.getByRole('radio').first()).toHaveAccessibleName(
        /Why does the fee go up\?/,
      );
      await expect(dialog.getByRole('button', { name: 'Mark as double' })).toBeDisabled();
      await dialog.getByRole('radio', { name: /Why does the fee go up\?/ }).check();
      await assertWcagAA(scrutineer, 'Choosing which question asks the same');
      await dialog.getByRole('button', { name: 'Mark as double' }).click();
      await expect(dialog).toHaveCount(0);

      // Everybody sees it without loading the page again.
      await expect(card(delegate, 'The fee: why?')).toHaveCount(0);
      await delegate.getByRole('checkbox', { name: 'Show completed' }).check();
      await expect(
        card(delegate, 'The fee: why?').getByRole('link', { name: 'Why does the fee go up?' }),
      ).toBeVisible();

      await scrutineer.getByRole('checkbox', { name: 'Show completed' }).check();
      await card(scrutineer, 'The fee: why?').getByRole('button', { name: 'Not double' }).click();
      await expect(card(delegate, 'The fee: why?').getByText('Same question as:')).toHaveCount(0);
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
      await adminClient.delete(`/api/v1/topics/${live.id}`);
      await adminClient.delete(`/api/v1/permission-roles/${role.body.id}`);
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
