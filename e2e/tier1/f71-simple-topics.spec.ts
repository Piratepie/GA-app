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

const today = () => new Date().toISOString().slice(0, 10);

test.describe('Tier 1 — F71: Topics of the current assembly', () => {
  test('T1-F71-01: Members see the topics of the current assembly and the open ones of anything else, and find older ones by searching @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const runId = uniqueRunId('simple');
    const [category, current, earlier] = await Promise.all([
      createCategory(adminClient),
      createEvent(adminClient, `Current ${runId}`),
      createEvent(adminClient, `Earlier ${runId}`),
    ]);
    const topic = {
      type: 'STANDARD',
      categoryId: category.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    };
    const topics = [
      await createTopic(adminClient, { ...topic, eventId: current.id, name: `Open ${runId}` }),
      await createTopic(adminClient, { ...topic, eventId: current.id, name: `Closed ${runId}` }),
      await createTopic(adminClient, { ...topic, eventId: earlier.id, name: `Old ${runId}` }),
      await createTopic(adminClient, { ...topic, eventId: earlier.id, name: `Other ${runId}` }),
    ] as const;
    try {
      const started = await adminClient.put(`/api/v1/events/${current.id}`, {
        name: current.name,
        startsOn: today(),
      });
      expect(started.status).toBe(200);
      for (const { id } of [topics[1], topics[2]]) {
        expect((await adminClient.post(`/api/v1/topics/${id}/close`)).status).toBe(200);
      }

      await loginViaCasUI(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/topics`);
      const main = page.getByRole('main');
      await expect(main.getByText(current.name)).toBeVisible();
      // Other events have topics too, so look only at the ones of this test.
      const names = main.getByRole('listitem').getByRole('heading');
      const byName = main.getByLabel('Filter by name');
      await byName.fill(runId);
      await expect(names).toHaveText([`Open ${runId}`, `Other ${runId}`, `Closed ${runId}`]);
      await expect(main.getByText(`Earlier ${runId}`)).toBeVisible();
      await expect(page.getByLabel('Search')).toHaveCount(0);
      await main.getByLabel('Status').selectOption('Open');
      await expect(names).toHaveText([`Open ${runId}`, `Other ${runId}`]);
      await byName.fill(`Closed ${runId}`);
      await expect(main.getByText('No items found.')).toBeVisible();
      await main.getByLabel('Status').selectOption('Open and closed');
      await expect(names).toHaveText([`Closed ${runId}`]);
      await byName.fill(runId);
      await main.getByRole('button', { name: 'Sort by Topic' }).click();
      await expect(names).toHaveText([`Closed ${runId}`, `Open ${runId}`, `Other ${runId}`]);
      await assertWcagAA(page, 'Topics of the current assembly');

      await main.getByRole('button', { name: 'More actions', exact: true }).click();
      await main.getByRole('link', { name: 'Search all topics' }).click();
      await page.getByLabel('Search').fill(`Old ${runId}`);
      await main.getByRole('link', { name: `Old ${runId}` }).click();
      await expect(page.getByRole('heading', { name: `Old ${runId}` })).toBeVisible();

      // A link from when the search was on the topics screen itself
      await page.goto(`${e2eEnv.baseUrl}/topics?eventId=${earlier.id}`);
      await expect(page).toHaveURL(`${e2eEnv.baseUrl}/topics/search?eventId=${earlier.id}`);
      await expect(names).toHaveText([`Other ${runId}`, `Old ${runId}`]);
    } finally {
      for (const { id } of topics) await adminClient.delete(`/api/v1/topics/${id}`);
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      for (const { id } of [current, earlier]) await adminClient.delete(`/api/v1/events/${id}`);
    }
  });
});
