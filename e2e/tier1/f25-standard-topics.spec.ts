import type { TopicDto } from '../fixtures/index.js';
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

// Who may do what, and when, is tested on the server: apps/api/tests/integration/topics
test.describe('Tier 1 — F25: Questions and answers in writing', () => {
  test('T1-F25-01: An administrator selects topics in the list and archives them together @m4 @ui @wcag', async ({
    adminClient,
    browser,
  }) => {
    const runId = uniqueRunId('select');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const topics: TopicDto[] = [];
    for (const name of ['One', 'Two', 'Three']) {
      topics.push(
        await createTopic(adminClient, {
          type: 'STANDARD',
          name: `${name} ${runId}`,
          content: '',
          categoryId: cat.id,
          eventId: evt.id,
          publishedSince: new Date().toISOString(),
          subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
        }),
      );
    }
    const context = await browser.newContext();
    const page = await context.newPage();
    const list = `${e2eEnv.baseUrl}/topics/search?eventId=${evt.id}`;
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(list);
      await page.getByRole('checkbox', { name: `Select One ${runId}` }).check();
      await page.getByRole('checkbox', { name: `Select Two ${runId}` }).check();
      await expect(page.getByText('2 selected')).toBeVisible();
      await assertWcagAA(page, 'Selected topics');
      await page.getByRole('button', { name: 'Archive' }).click();
      await expect(page.getByRole('link', { name: `One ${runId}` })).toHaveCount(0);
      await expect(page.getByRole('link', { name: `Two ${runId}` })).toHaveCount(0);
      await expect(page.getByRole('link', { name: `Three ${runId}` })).toBeVisible();

      await page.goto(`${list}&archived=true`);
      await page.getByRole('checkbox', { name: 'Select all' }).check();
      await page.getByRole('button', { name: 'Unarchive' }).click();
      await page.goto(list);
      await expect(page.getByRole('link', { name: runId })).toHaveCount(3);

      await loginAs(page, PERSONAS.delegateNL.id);
      await page.goto(list);
      await expect(page.getByRole('link', { name: runId })).toHaveCount(3);
      await expect(page.getByRole('checkbox', { name: 'Select all' })).toHaveCount(0);
    } finally {
      await context.close();
      for (const { id } of topics) await adminClient.delete(`/api/v1/topics/${id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F25-02: Somebody asks, the candidate answers, and both see it without reloading @m4 @ui @sse', async ({
    adminClient,
    browser,
  }) => {
    const runId = uniqueRunId('written');
    const [category, event] = [await createCategory(adminClient), await createEvent(adminClient)];
    const topic = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `Candidate ${runId}`,
      categoryId: category.id,
      eventId: event.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const contexts = [await browser.newContext(), await browser.newContext()] as const;
    try {
      const [nora, marco] = [await contexts[0].newPage(), await contexts[1].newPage()];
      await loginAs(nora, PERSONAS.delegateNL.id);
      await loginAs(marco, PERSONAS.delegateIT.id);
      // The list has it, although it does not belong to the current assembly
      await nora.goto(`${e2eEnv.baseUrl}/topics`);
      await expect(nora.getByRole('link', { name: `Candidate ${runId}` })).toBeVisible();
      await expect(nora.getByText(event.name)).toBeVisible();
      for (const page of [nora, marco]) {
        await page.goto(`${e2eEnv.baseUrl}/topics/${topic.id}`);
        await expect(page.getByText('No questions yet.')).toBeVisible();
      }
      // Only who the topic is about can answer
      const answer = (page: typeof nora) =>
        page.getByRole('button', { name: 'Answer', exact: true });

      await nora.getByRole('button', { name: 'Ask a question' }).click();
      await nora.getByLabel('Your question in short').fill(`Why you? ${runId}`);
      await nora.getByRole('button', { name: 'Post question' }).click();
      await expect(marco.getByText(`Why you? ${runId}`)).toBeVisible();
      await expect(nora.getByText(`Why you? ${runId}`)).toBeVisible();
      await expect(answer(nora)).toHaveCount(0);

      await answer(marco).click();
      await marco.getByLabel('Your answer').fill(`Because ${runId}`);
      await marco.getByRole('button', { name: 'Post answer' }).click();
      await expect(nora.getByText(`Because ${runId}`)).toBeVisible();
    } finally {
      for (const context of contexts) await context.close();
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });

  test('T1-F25-03: Who answers is found by name and section, not only by username @m4 @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const runId = uniqueRunId('person');
    const [category, event] = await Promise.all([
      createCategory(adminClient),
      createEvent(adminClient),
    ]);
    const topic = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `Budget ${runId}`,
      categoryId: category.id,
      eventId: event.id,
      subjects: [{ type: 'SECTION', name: 'ESN Test' }],
    });
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/edit`);
      await page.getByRole('tab', { name: 'People and documents' }).click();
      await page.getByRole('button', { name: 'Add somebody' }).click();
      const { id, firstName, lastName, section } = PERSONAS.delegateIT;
      await page.getByLabel('Person 2').fill(`${section} ${firstName}`);
      await page.getByRole('option', { name: `${firstName} ${lastName}` }).click();
      await expect(page.getByLabel('Person 2')).toHaveValue(id);
      await expect(page.getByLabel('Person 2')).toHaveAccessibleDescription(
        new RegExp(`${firstName} ${lastName}.*${section}`),
      );
      // ESN Accounts told nothing about this person yet, so the team fills in the name.
      await page.getByRole('button', { name: 'Add somebody' }).click();
      await page.getByLabel('Person 3').fill(`Anna ${runId}`);
      await expect(page.getByText('Nobody found.')).toBeVisible();
      await page.getByRole('button', { name: 'Add a new person' }).click();
      const added = page.getByRole('group', { name: 'Person 3' });
      await expect(added.getByLabel('First and last name')).toHaveValue(`Anna ${runId}`);
      await added.getByLabel('ESN Accounts username').fill(`new.${runId}`);
      await assertWcagAA(page, 'Choosing who answers in a topic');
      await page.getByRole('button', { name: 'Save' }).click();
      await expect(page.getByRole('main').getByText(`${firstName} ${lastName}`)).toBeVisible();
      await expect(page.getByRole('main').getByText(`Anna ${runId}`)).toBeVisible();

      // Next time the name is there already.
      await page.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/edit`);
      await page.getByRole('tab', { name: 'People and documents' }).click();
      await expect(added.getByLabel('First and last name')).toHaveValue(`Anna ${runId}`);
      await page.getByRole('button', { name: 'Add somebody' }).click();
      await page.getByRole('button', { name: 'Add a new person' }).click();
      const again = page.getByRole('group', { name: 'Person 4' });
      await again.getByLabel('ESN Accounts username').fill(`new.${runId}`);
      await expect(again.getByLabel('First and last name')).toHaveValue(`Anna ${runId}`);
    } finally {
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
