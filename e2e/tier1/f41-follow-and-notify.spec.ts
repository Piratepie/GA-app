import {
  assertWcagAA,
  createCategory,
  createEvent,
  createTopic,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

const PHONE = { width: 360, height: 740 };

test.describe('Tier 1 — F41: Follow and notify', () => {
  test('T1-F41-01: A delegate follows a topic on a phone, hears of changes and of a vote, and switches it off @m6 @ui @wcag', async ({
    adminClient,
    browser,
  }) => {
    const run = uniqueRunId('follow');
    const event = await createEvent(adminClient);
    const category = await createCategory(adminClient);
    const topic = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `Candidate ${run}`,
      categoryId: category.id,
      eventId: event.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'SECTION', name: 'ESN Test' }],
    });
    const changeTopic = async (content: string) => {
      const res = await adminClient.put(`/api/v1/topics/${topic.id}`, { content });
      expect(res.status).toBe(200);
    };
    const vote = await createVotingSession(adminClient, {
      name: `Budget ${run}`,
      type: 'FORM_SECRET',
      publishedSince: new Date().toISOString(),
    });
    const context = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true });
    try {
      const phone = await context.newPage();
      await loginAs(phone, PERSONAS.delegateNL.id);
      // Other tests can leave notifications behind for the same person.
      await phone.goto(`${e2eEnv.baseUrl}/notifications`);
      await expect(phone.getByRole('heading', { name: 'Notifications' })).toBeVisible();
      await expect(phone.locator('.animate-pulse')).toHaveCount(0);
      const markAll = phone.getByRole('button', { name: 'Mark all as read' });
      if (await markAll.isVisible()) await markAll.click();
      await expect(phone.getByRole('link', { name: 'Notifications', exact: true })).toBeVisible();

      await phone.goto(`${e2eEnv.baseUrl}/topics/${topic.id}`);
      await phone.getByRole('button', { name: 'Follow', exact: true }).click();
      await expect(phone.getByRole('button', { name: 'Following' })).toBeVisible();
      await assertWcagAA(phone, 'Topic that somebody follows');

      // Two changes are one line, and arrive without loading the page again.
      await changeTopic('<p>First</p>');
      await changeTopic('<p>Second</p>');
      await phone.getByRole('link', { name: 'Notifications, 1 new' }).click();
      await expect(
        phone.getByRole('main').getByRole('link', { name: `Candidate ${run}` }),
      ).toContainText('The topic was changed');
      await assertWcagAA(phone, 'Notifications on a phone');

      // An open vote needs somebody now, so it also pops up.
      await adminClient.put(`/api/v1/voting-sessions/${vote.id}/ballots`, {
        ballots: [{ text: 'Approve?', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
      });
      await adminClient.post(`/api/v1/voting-sessions/${vote.id}/voters`, {
        voters: [{ voterIdentifier: 'NL', label: 'NL', holderUserId: PERSONAS.delegateNL.id }],
      });
      const start = await adminClient.post(`/api/v1/voting-sessions/${vote.id}/start`, {
        endsAt: futureIso(10),
      });
      expect(start.status).toBe(200);
      await expect(
        phone.getByRole('status').getByText(`Voting opened: Budget ${run}`),
      ).toBeVisible();
      await phone
        .getByRole('main')
        .getByRole('link', { name: `Budget ${run}` })
        .click();
      await phone.waitForURL(`**/voting/${vote.id}`);
      await expect(phone.getByRole('link', { name: 'Notifications, 1 new' })).toBeVisible();

      await phone.goto(`${e2eEnv.baseUrl}/notifications`);
      await phone.getByRole('button', { name: 'Mark all as read' }).click();
      await expect(phone.getByRole('link', { name: 'Notifications', exact: true })).toBeVisible();
      const settings = phone.getByRole('button', { name: 'Notification settings' });
      const preferences = phone.getByRole('dialog', { name: 'Notification settings' });
      await settings.click();
      await preferences.getByRole('tab', { name: 'What to receive' }).click();
      const topics = preferences.getByRole('switch', { name: 'Topics I follow' });
      await topics.click();
      await expect(topics).not.toBeChecked();
      await expect(topics).toBeEnabled();
      await changeTopic('<p>Third</p>');
      await phone.reload();
      await expect(phone.getByRole('link', { name: 'Notifications', exact: true })).toBeVisible();
      await settings.click();
      await preferences.getByRole('tab', { name: 'What to receive' }).click();
      await expect(topics).not.toBeChecked();
      await topics.click();
      await expect(topics).toBeChecked();
      await expect(topics).toBeEnabled();
    } finally {
      await context.close();
      await deleteVotingSession(adminClient, vote.id);
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
