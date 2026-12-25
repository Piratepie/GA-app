import {
  createCategory,
  createEvent,
  createTopic,
  createVotingSession,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F59: The way around the app', () => {
  test('T1-F59-01: Every page opened from a list has a link back to it on a phone @ui', async ({
    adminClient,
    page,
  }) => {
    const runId = uniqueRunId('back');
    const now = new Date().toISOString();
    const [category, event] = await Promise.all([
      createCategory(adminClient),
      createEvent(adminClient),
    ]);
    const topic = { categoryId: category.id, eventId: event.id, publishedSince: now };
    const standard = await createTopic(adminClient, {
      ...topic,
      type: 'STANDARD',
      name: `Written ${runId}`,
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const live = await createTopic(adminClient, { ...topic, type: 'LIVE', name: `Live ${runId}` });
    const vote = await createVotingSession(adminClient, {
      name: `Vote ${runId}`,
      type: 'FORM_PUBLIC',
      eventId: event.id,
      publishedSince: now,
    });
    try {
      await page.setViewportSize({ width: 390, height: 844 });
      await loginViaCasUI(page, PERSONAS.admin.id);
      for (const [path, link, list] of [
        [`/topics/${standard.id}/standard`, 'Topics', '/topics'],
        [`/topics/${live.id}/live`, 'Topics', '/topics'],
        ['/topics/overview', 'Topics', '/topics'],
        ['/topics/search', 'Topics', '/topics'],
        [`/voting/${vote.id}`, 'All votes', '/voting'],
        [`/voting/${vote.id}/manage`, 'All votes', '/voting'],
        [`/voting/weights?event=${event.id}`, 'All votes', '/voting'],
        [`/voting/delegates?event=${event.id}`, 'All votes', '/voting'],
      ] as const) {
        await page.goto(`${e2eEnv.baseUrl}${path}`);
        await page.getByRole('main').getByRole('link', { name: link, exact: true }).click();
        await expect(page).toHaveURL(`${e2eEnv.baseUrl}${list}`);
      }
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${vote.id}`);
      for (const { id } of [standard, live]) await adminClient.delete(`/api/v1/topics/${id}`);
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
