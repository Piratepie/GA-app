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

test.describe('Tier 1 — F42: Links to questions, answers and appreciations', () => {
  test('T1-F42-01: Somebody copies a link on a phone, and it opens the exact answer or message after signing in @m4 @ui @wcag', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const [category, event, delegate] = await Promise.all([
      createCategory(adminClient),
      createEvent(adminClient),
      clientAs('delegateNL'),
    ]);
    const base = {
      categoryId: category.id,
      eventId: event.id,
      publishedSince: new Date().toISOString(),
      content: '<p>Read this first.</p>'.repeat(40),
    };
    const topic = await createTopic(adminClient, {
      ...base,
      type: 'STANDARD',
      name: 'Budget',
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const live = await createTopic(adminClient, {
      ...base,
      type: 'LIVE',
      name: 'Plenary',
      mustBeSigned: false,
      appreciations: true,
    });
    const phoneContext = await browser.newContext({ viewport: PHONE });
    const guestContext = await browser.newContext();
    try {
      // More questions than fit on the screen; the first one is at the end.
      const questions: string[] = [];
      for (let i = 0; i < 12; i += 1) {
        const { body } = await delegate.post<{ id: string }>(`/api/v1/topics/${topic.id}/posts`, {
          kind: 'QUESTION',
          summary: `Question number ${i}`,
        });
        questions.push(body.id);
      }
      const answers: string[] = [];
      for (const text of ['The first answer. '.repeat(100), 'The second answer.']) {
        const answer = { kind: 'ANSWER', parentId: questions[0], text };
        const url = `/api/v1/topics/${topic.id}/posts`;
        answers.push((await adminClient.post<{ id: string }>(url, answer)).body.id);
      }
      await adminClient.post(`/api/v1/topics/${live.id}/open`);
      const liveQuestions: string[] = [];
      for (let i = 0; i < 8; i += 1) {
        const { body } = await delegate.post<{ id: string }>(`/api/v1/topics/${live.id}/posts`, {
          kind: 'QUESTION',
          summary: `Live question ${i}`,
        });
        liveQuestions.push(body.id);
      }

      const appreciation = await delegate.post<{ id: string }>(`/api/v1/topics/${live.id}/posts`, {
        kind: 'APPRECIATION',
        text: 'Thank you for the coffee',
        anonymous: true,
      });

      const phone = await phoneContext.newPage();
      await loginAs(phone, PERSONAS.delegateNL.id);
      await phone.goto(`${e2eEnv.baseUrl}/topics/${topic.id}`);
      await phone.getByLabel('Search questions').fill('number 0');
      await expect(phone.getByRole('heading', { name: 'Question number 1' })).toHaveCount(0);
      await expect(phone.getByRole('heading', { name: 'Question number 0' })).toBeVisible();
      await assertWcagAA(phone, 'A question that somebody searched on a phone');

      // The links in e-mails and between questions that ask the same
      const link = (topicId: string, postId = '') =>
        `${e2eEnv.baseUrl}/topics/${topicId}?post=${postId}`;
      const answerUrl = link(topic.id, answers[1]);
      const questionUrl = link(live.id, liveQuestions[0]);

      // Somebody else, who is not signed in yet
      const guest = await guestContext.newPage();
      await guest.goto(answerUrl);
      await guest.locator('a[href*="/auth/cas/login"]').click();
      await guest.locator(`[data-testid="fake-cas-user-${PERSONAS.delegateIT.id}"]`).click();
      await expect(guest).toHaveURL(answerUrl);
      await expect(guest.getByText('The second answer.')).toBeInViewport();

      await guest.goto(questionUrl);
      await expect(guest.getByRole('heading', { name: 'Live question 0' })).toBeInViewport();
      await assertWcagAA(guest, 'One question of a live topic');
      expect(await guest.content()).not.toContain(PERSONAS.delegateNL.id);

      // An appreciation is in the other tab, which the link opens
      await guest.goto(`${e2eEnv.baseUrl}/topics/${live.id}?post=${appreciation.body.id}`);
      await expect(guest.getByText('Thank you for the coffee')).toBeInViewport();

      // The address from before, as in old e-mails
      await guest.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/standard?question=${questions[0]}`);
      await expect(guest).toHaveURL(new RegExp(`/topics/${topic.id}\\?post=${questions[0]}$`));

      // A link gives no access
      await adminClient.put(`/api/v1/topics/${topic.id}`, { publishedSince: null });
      await guest.goto(answerUrl);
      await expect(
        guest.getByText('This topic does not exist, or is not visible to you.'),
      ).toBeVisible();
      await expect(guest.getByText('The second answer.')).toHaveCount(0);
    } finally {
      await phoneContext.close();
      await guestContext.close();
      for (const { id } of [topic, live]) await adminClient.delete(`/api/v1/topics/${id}`);
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
