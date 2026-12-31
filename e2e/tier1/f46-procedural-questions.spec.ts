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
} from '../fixtures/index.js';

const PHONE = { width: 360, height: 740 };

test.describe('Tier 1 — F46: Procedural questions', () => {
  test('T1-F46-01: A delegate asks one in the topic, and the chair handles it like any other question @m6 @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const role = await adminClient.post<{ id: string }>('/api/v1/permission-roles', {
      name: `Delegates ${event.id}`,
      permissions: ['agenda.propose'],
      members: [PERSONAS.delegateNL.id],
    });
    const category = await createCategory(adminClient);
    const topic = await createTopic(adminClient, {
      type: 'LIVE',
      name: 'Budget 2027',
      content: '',
      categoryId: category.id,
      eventId: event.id,
      publishedSince: new Date().toISOString(),
    });
    await adminClient.post(`/api/v1/topics/${topic.id}/open`);
    const options = { viewport: PHONE, isMobile: true, hasTouch: true };
    const contexts = await Promise.all([browser.newContext(options), browser.newContext(options)]);
    try {
      const [nl, it] = await Promise.all(contexts.map((context) => context.newPage()));
      if (!nl || !it) throw new Error('No phones');
      await Promise.all([
        loginAs(page, PERSONAS.admin.id),
        loginAs(nl, PERSONAS.delegateNL.id),
        loginAs(it, PERSONAS.delegateIT.id),
      ]);
      const url = `${e2eEnv.baseUrl}/topics/${topic.id}`;
      await Promise.all([page, nl, it].map((screen) => screen.goto(url)));

      // Whoever has no right to it does not see the button.
      await it.getByRole('button', { name: 'Ask a question' }).click();
      await it.getByLabel('Your question in short').fill('Where is the travel fund?');
      await it.getByRole('button', { name: 'Post question' }).click();
      await expect(it.getByRole('button', { name: 'Procedural', exact: true })).toHaveCount(0);

      await nl.getByRole('button', { name: 'Procedural', exact: true }).click();
      await nl.getByLabel('Your question in short').fill('Can we vote now?');
      await assertWcagAA(nl, 'Asking a procedural question on a phone');
      await nl.getByRole('button', { name: 'Post question' }).click();

      // Everybody sees it by itself, before the other questions, and what it is.
      for (const screen of [page, it]) {
        const first = screen.getByRole('article').first();
        await expect(first).toContainText('Can we vote now?');
        await expect(first).toContainText('Procedural');
        await expect(screen.getByText('Where is the travel fund?')).toBeVisible();
      }
      const width = await it.evaluate(() => document.documentElement.scrollWidth);
      expect(width).toBeLessThanOrEqual(PHONE.width);
      await assertWcagAA(it, 'A procedural question on a phone');

      const question = page.getByRole('article').first();
      await question.getByRole('button', { name: 'Discuss now' }).click();
      await question.getByRole('button', { name: 'Mark as completed' }).click();
      await expect(it.getByText('Can we vote now?')).toHaveCount(0);
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
      await adminClient.delete(`/api/v1/permission-roles/${role.body.id}`);
      await adminClient.post(`/api/v1/events/${event.id}/archive`);
    }
  });
});
