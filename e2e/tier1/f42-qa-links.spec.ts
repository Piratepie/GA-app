import {
  assertWcagAA,
  chooseInRow,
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

test.describe('Tier 1 — F42: Links to questions, answers and live messages', () => {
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
    const phoneContext = await browser.newContext({
      viewport: PHONE,
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const guestContext = await browser.newContext();
    try {
      // More questions than fit on one page of the list; the first one is on the last page.
      const questions: string[] = [];
      for (let i = 0; i < 12; i += 1) {
        const { body } = await delegate.post<{ id: string }>(
          `/api/v1/topics/${topic.id}/questions`,
          { summary: `Question number ${i}` },
        );
        questions.push(body.id);
      }
      const answers = `/api/v1/topics/${topic.id}/questions/${questions[0]}/answers`;
      await adminClient.post(answers, { text: 'The first answer. '.repeat(100) });
      await adminClient.post(answers, { text: 'The second answer.' });
      await adminClient.post(`/api/v1/topics/${live.id}/open`);
      for (let i = 0; i < 8; i += 1) {
        await delegate.post(`/api/v1/topics/${live.id}/messages`, {
          type: 'QUESTION',
          summary: `Live question ${i}`,
          anonymous: true,
        });
      }

      const appreciation = await delegate.post<{ id: string }>(
        `/api/v1/topics/${live.id}/messages`,
        { type: 'APPRECIATION', text: 'Thank you for the coffee', anonymous: true },
      );

      const phone = await phoneContext.newPage();
      await loginAs(phone, PERSONAS.delegateNL.id);
      const copied = () => phone.evaluate(() => navigator.clipboard.readText());

      // The search is in the address too, and opening a question changes the address.
      await phone.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/standard`);
      await phone.getByLabel('Search questions').fill('number 0');
      await expect(phone).toHaveURL(/search=number\+0/);
      await phone.getByRole('link', { name: 'Question number 0' }).click();
      await expect(phone).toHaveURL(new RegExp(`\\?question=${questions[0]}$`));
      await expect(phone.getByRole('link', { name: 'Question number 1' })).toHaveCount(0);
      await assertWcagAA(phone, 'One question on a phone');
      await phone.goBack();
      await expect(phone.getByLabel('Search questions')).toHaveValue('number 0');

      const answer = phone
        .getByRole('article')
        .filter({ hasText: 'The second answer.' })
        // An answer is an article within the article of its question
        .last();
      await answer.getByRole('button', { name: /^More actions/ }).click();
      await answer.getByRole('button', { name: 'Copy link' }).click();
      await expect(phone.getByText('Link copied.')).toBeVisible();
      const answerUrl = await copied();

      await phone.goto(`${e2eEnv.baseUrl}/topics/${live.id}/live`);
      await chooseInRow(phone, 'Live question 0', 'Copy link');
      await expect(phone.getByText('Link copied.')).toBeVisible();
      const messageUrl = await copied();

      // Somebody else, who is not signed in yet
      const guest = await guestContext.newPage();
      await guest.goto(answerUrl);
      await guest.locator('a[href*="/auth/cas/login"]').click();
      await guest.locator(`[data-testid="fake-cas-user-${PERSONAS.delegateIT.id}"]`).click();
      await expect(guest).toHaveURL(answerUrl);
      await expect(guest.getByText('The second answer.')).toBeInViewport();

      await guest.goto(messageUrl);
      await expect(guest.getByRole('heading', { name: 'Live question 0' })).toBeInViewport();
      await assertWcagAA(guest, 'One live message');
      expect(await guest.content()).not.toContain(PERSONAS.delegateNL.id);

      // An appreciation is in the other tab, which the link opens
      await guest.goto(`${e2eEnv.baseUrl}/topics/${live.id}/live?message=${appreciation.body.id}`);
      await expect(guest.getByText('Thank you for the coffee')).toBeInViewport();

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
