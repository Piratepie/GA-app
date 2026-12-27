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

test.describe('Tier 1 — F41: Automatic badges', () => {
  test('T1-F41-01: An administrator sets a goal, and a member sees on a phone how to earn the badge and how far they are @m5 @ui @wcag', async ({
    adminClient,
    browser,
    clientAs,
    page,
  }) => {
    test.setTimeout(90_000);
    const badge = 'QUESTIONS_MASTER';
    const member = PERSONAS.restrictedUser;
    const setRule = (goal: number | null) =>
      adminClient.put(`/api/v1/badges/${badge}/rule`, { isOn: true, goal });
    const takeBack = () => adminClient.delete(`/api/v1/users/${member.id}/badges/${badge}`);
    const phoneContext = await browser.newContext({
      viewport: { width: 360, height: 780 },
      hasTouch: true,
    });
    try {
      await setRule(null);
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/configurations?tab=badges`);
      await expect(page.getByText('Ask 10 questions in topics.')).toBeVisible();
      await page.getByRole('button', { name: 'Edit Question Master' }).click();
      await page.getByLabel('Number needed').fill('500');
      await assertWcagAA(page, 'F41 badge rule');
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(page.getByText('Ask 500 questions in topics.')).toBeVisible();

      await takeBack();
      const [category, event, client] = await Promise.all([
        createCategory(adminClient),
        createEvent(adminClient),
        clientAs('restrictedUser'),
      ]);
      const topic = await createTopic(adminClient, {
        type: 'STANDARD',
        name: 'Badges',
        content: '<p>Topic</p>',
        categoryId: category.id,
        eventId: event.id,
        publishedSince: new Date().toISOString(),
        subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
      });
      const ask = () =>
        client.post(`/api/v1/topics/${topic.id}/questions`, { summary: 'Why?', text: 'So' });
      expect((await ask()).status).toBe(201);

      const phone = await phoneContext.newPage();
      await loginAs(phone, member.id);
      await phone.goto(`${e2eEnv.baseUrl}/profile`);
      await phone.getByText('more that you can earn').click();
      const card = phone.getByRole('listitem').filter({ hasText: 'Question Master' });
      await expect(card).toContainText('Ask 500 questions in topics.');
      await expect(card).toContainText(/\d+ of 500/);
      await phone.getByText('that the GA team gives by hand').click();
      await expect(phone.getByText('Chairing Wizard')).toBeVisible();
      await assertWcagAA(phone, 'F41 profile on a phone');
      const overflow = await phone.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);

      await setRule(2);
      expect((await ask()).status).toBe(201);
      await phone.reload();
      await phone.getByRole('button', { name: 'Question Master' }).click();
      await expect(phone.getByRole('dialog')).toContainText('How to earn it: Ask 2 questions');
    } finally {
      await setRule(null);
      await takeBack();
      await phoneContext.close();
    }
  });
});
