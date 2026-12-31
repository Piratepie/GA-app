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

test.describe('Tier 1 — F43: Reports that a live question was already answered', () => {
  test('T1-F43-01: A delegate reports a live question and the chair confirms it @m3 @ui @wcag', async ({
    adminClient,
    clientAs,
    browser,
  }) => {
    const runId = uniqueRunId('rep');
    const [category, event, author] = await Promise.all([
      createCategory(adminClient),
      createEvent(adminClient),
      clientAs('delegateNL'),
    ]);
    const base = {
      categoryId: category.id,
      eventId: event.id,
      publishedSince: new Date().toISOString(),
    };
    const budget = await createTopic(adminClient, {
      ...base,
      type: 'STANDARD',
      name: `Budget ${runId}`,
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const live = await createTopic(adminClient, {
      ...base,
      type: 'LIVE',
      name: `Plenary ${runId}`,
    });
    const phone = await browser.newContext({ viewport: PHONE });
    const chair = await browser.newContext({ viewport: PHONE });
    try {
      await adminClient.post(`/api/v1/topics/${live.id}/open`);
      const written = await author.post<{ id: string }>(`/api/v1/topics/${budget.id}/questions`, {
        summary: `Why does the ${runId} membership fee increase?`,
      });
      await adminClient.post(`/api/v1/topics/${budget.id}/questions/${written.body.id}/answers`, {
        text: 'Because the costs went up.',
      });
      for (const summary of [`${runId} membership fee`, `${runId} next venue`]) {
        await author.post(`/api/v1/topics/${live.id}/messages`, { type: 'QUESTION', summary });
      }

      const delegate = await phone.newPage();
      const moderator = await chair.newPage();
      await Promise.all([
        loginAs(delegate, PERSONAS.delegateIT.id),
        loginAs(moderator, PERSONAS.admin.id),
      ]);
      const url = `${e2eEnv.baseUrl}/topics/${live.id}/live`;
      await Promise.all([delegate.goto(url), moderator.goto(url)]);
      const card = (page: typeof delegate, summary: string) =>
        page.locator('[id^="message-"]').filter({
          has: page.getByRole('heading', { name: `${runId} ${summary}` }),
        });

      // One question with the written answer, the other with a description
      const openMenu = (summary: string) =>
        card(delegate, summary)
          .getByRole('button', { name: /^More actions/ })
          .click();
      await openMenu('membership fee');
      await card(delegate, 'membership fee')
        .getByRole('button', { name: 'Already answered?' })
        .click();
      const dialog = delegate.getByRole('dialog');
      await dialog.getByRole('radio', { name: /membership fee increase/ }).check();
      await assertWcagAA(delegate, 'Report dialog');
      await dialog.getByRole('button', { name: 'Send report' }).click();
      await expect(dialog).toHaveCount(0);
      await openMenu('membership fee');
      await expect(
        card(delegate, 'membership fee').getByRole('button', { name: 'Reported as answered' }),
      ).toBeDisabled();

      await openMenu('next venue');
      await card(delegate, 'next venue').getByRole('button', { name: 'Already answered?' }).click();
      await dialog.getByLabel('Where was it answered?').fill('In the opening plenary');
      await dialog.getByRole('button', { name: 'Send report' }).click();
      await expect(dialog).toHaveCount(0);
      await expect(delegate.getByText('Only moderators see this list')).toHaveCount(0);

      // The chair's open screen shows them without a reload
      await expect(
        moderator.getByRole('heading', { name: '2 questions reported as already answered' }),
      ).toBeVisible({ timeout: 15_000 });
      await expect(moderator.getByText('In the opening plenary')).toBeVisible();
      await assertWcagAA(moderator, 'Reports for the chair');
      const overflow = await moderator.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);

      await moderator
        .getByRole('button', { name: `Confirm it was answered: ${runId} membership fee` })
        .click();
      await moderator
        .getByRole('button', { name: `Not answered yet: ${runId} next venue` })
        .click();
      await expect(moderator.getByText('Only moderators see this list')).toHaveCount(0);

      // Everybody sees where the answer is
      const answered = card(delegate, 'membership fee');
      await expect(answered).toHaveCount(0);
      await delegate.getByRole('checkbox', { name: 'Show completed' }).check();
      await expect(answered.getByText('Completed')).toBeVisible();
      await expect(card(delegate, 'next venue').getByText('Completed')).toHaveCount(0);
      await answered.getByRole('link', { name: /membership fee increase/ }).click();
      await expect(delegate.getByText('Because the costs went up.')).toBeVisible();
    } finally {
      await Promise.all([phone.close(), chair.close()]);
      for (const { id } of [budget, live]) await adminClient.delete(`/api/v1/topics/${id}`);
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
