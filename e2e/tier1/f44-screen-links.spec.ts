import type { Page } from '@playwright/test';
import {
  assertWcagAA,
  createEvent,
  createOpportunity,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

const PHONE = { width: 360, height: 740 };

const copyLink = async (page: Page, to: string) => {
  await page.getByRole('button', { name: `Copy link: ${to}` }).click();
  await expect(page.getByText('Link copied.')).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
};

test.describe('Tier 1 — F44: Links to agenda items, applications and voting tabs', () => {
  test('T1-F44-01: A copied link opens the exact agenda item, application or tab @m6 @ui @wcag', async ({
    adminClient,
    clientAs,
    browser,
  }) => {
    const runId = uniqueRunId('link');
    const [event, dutch, italian] = await Promise.all([
      createEvent(adminClient),
      clientAs('delegateNL'),
      clientAs('delegateIT'),
    ]);
    const publishedSince = new Date().toISOString();
    const opportunity = await createOpportunity(adminClient, {
      name: `Board call ${runId}`,
      content: '<p>Read this first.</p>'.repeat(40),
      publishedSince,
    });
    const vote = await createVotingSession(adminClient, {
      name: `Vote ${runId}`,
      type: 'FORM_PUBLIC',
      isWeighted: false,
      eventId: event.id,
      publishedSince,
    });
    const chair = await browser.newContext({
      viewport: PHONE,
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const member = await browser.newContext({ viewport: PHONE });
    const itemIds: string[] = [];
    try {
      for (let i = 0; i < 12; i += 1) {
        const { body } = await adminClient.post<{ items: { id: string }[] }>(
          `/api/v1/agenda/${event.id}/items`,
          { title: `Item ${i} ${runId}` },
        );
        itemIds.splice(0, itemIds.length, ...body.items.map((item) => item.id));
      }
      await adminClient.put(`/api/v1/agenda/${event.id}`, { isPublished: true });
      const applications = `/api/v1/opportunities/${opportunity.id}/applications`;
      await dutch.post(applications, { motivation: 'Dutch motivation. '.repeat(60) });
      const own = await italian.post<{ id: string }>(applications, { motivation: 'Pick me' });
      expect(own.status).toBe(201);

      const [admin, delegate] = await Promise.all([chair.newPage(), member.newPage()]);
      await Promise.all([
        loginAs(admin, PERSONAS.admin.id),
        loginAs(delegate, PERSONAS.delegateIT.id),
      ]);

      await admin.goto(`${e2eEnv.baseUrl}/agenda?event=${event.id}`);
      await admin.getByText(`Item 11 ${runId}`).click();
      const itemUrl = await copyLink(admin, `Item 11 ${runId}`);
      await delegate.goto(itemUrl);
      const linked = delegate.getByRole('dialog', { name: `Item 11 ${runId}` });
      await expect(linked.getByRole('heading', { name: `Item 11 ${runId}` })).toBeInViewport();
      await expect(delegate.getByRole('dialog')).toHaveCount(1);
      await assertWcagAA(delegate, 'Linked agenda item');
      await delegate.goto(itemUrl.replace(/item=.*/, 'item=deleted'));
      await expect(
        delegate.getByText('The agenda item this link points at was deleted.'),
      ).toBeVisible();

      const applicant = `${PERSONAS.delegateIT.firstName} ${PERSONAS.delegateIT.lastName}`;
      await admin.goto(`${e2eEnv.baseUrl}/opportunities/${opportunity.id}`);
      await admin.getByRole('tab', { name: 'Applications (2)' }).click();
      const applicationUrl = await copyLink(admin, applicant);
      expect(applicationUrl).toContain(`?application=${own.body.id}`);
      await admin.goto(applicationUrl);
      await expect(admin.getByRole('heading', { name: applicant })).toBeInViewport();
      await delegate.goto(applicationUrl);
      await expect(delegate.getByText('Pick me')).toBeInViewport();

      // A link gives no access
      const { body } = await adminClient.get<{ applications: { id: string }[] }>(applications);
      const other = body.applications.find(({ id }) => id !== own.body.id);
      await delegate.goto(applicationUrl.replace(own.body.id, other?.id ?? ''));
      await expect(delegate.getByText(/was withdrawn, or is not visible to you/)).toBeVisible();
      await expect(delegate.getByText('Dutch motivation.')).toHaveCount(0);

      await admin.goto(`${e2eEnv.baseUrl}/voting/${vote.id}/manage`);
      await admin.getByRole('tab', { name: 'Voters' }).click();
      await expect(admin).toHaveURL(/manage\?tab=voters$/);
      await admin.reload();
      await expect(admin.getByRole('tab', { name: 'Voters' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await admin.goto(`${e2eEnv.baseUrl}/voting/${vote.id}/manage?tab=nothing`);
      await expect(admin.getByRole('tab', { name: 'Start' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
    } finally {
      await Promise.all([chair.close(), member.close()]);
      for (const id of itemIds) await adminClient.delete(`/api/v1/agenda/items/${id}`);
      await deleteVotingSession(adminClient, vote.id);
      await adminClient.delete(`/api/v1/opportunities/${opportunity.id}`);
      await adminClient.post(`/api/v1/events/${event.id}/archive`);
    }
  });
});

test.describe('Tier 1 — F44: Links that do not work', () => {
  test('T1-F44-02: A wrong or old link says so and shows the way on @ui @wcag', async ({
    page,
  }) => {
    await loginAs(page, PERSONAS.delegateNL.id);

    await page.goto(`${e2eEnv.baseUrl}/no-such-page`);
    await expect(page.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
    await expect(page).toHaveURL(/\/no-such-page$/);
    await assertWcagAA(page, 'An address that does not exist');

    await page.goto(`${e2eEnv.baseUrl}/voting/deleted`);
    await expect(page.getByRole('heading', { name: 'You cannot open this' })).toBeVisible();
    await page.getByRole('link', { name: 'Go to Voting' }).click();
    await expect(page).toHaveURL(/\/voting$/);

    await page.route('**/api/v1/topics/later', (route) => route.abort());
    await page.goto(`${e2eEnv.baseUrl}/topics/later`);
    await expect(page.getByRole('heading', { name: 'This page did not load' })).toBeVisible();
    await page.unroute('**/api/v1/topics/later');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'You cannot open this' })).toBeVisible();
  });
});
