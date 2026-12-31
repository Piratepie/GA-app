import type { Page } from '@playwright/test';
import {
  assertWcagAA,
  createEvent,
  deleteVotingSession,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  test,
  withConfigBackup,
} from '../fixtures/index.js';

const PHONE = { width: 390, height: 844 };

/** The day `days` from now, as YYYY-MM-DD. */
const dayFromNow = (days: number) =>
  new Date(Date.now() + days * 24 * 60 * 60_000).toISOString().slice(0, 10);

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe('Tier 1 — F37: Proposals and amendments', () => {
  test('T1-F37-01: A proposal is submitted, sent back, published, amended, put to a vote and adopted @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    test.setTimeout(90_000);
    const event = await createEvent(adminClient);
    const listUrl = `${e2eEnv.baseUrl}/proposals?event=${event.id}`;
    const phoneContext = await browser.newContext({ viewport: PHONE, hasTouch: true });
    let sessionId: string | undefined;
    try {
      const phone = await phoneContext.newPage();
      await Promise.all([loginAs(page, PERSONAS.admin.id), loginAs(phone, PERSONAS.dashMgr.id)]);

      // Without a first day there are no deadlines, so nobody can submit yet.
      await phone.goto(listUrl);
      await expect(phone.getByText('The date of this assembly is not known yet')).toBeVisible();
      await expect(phone.getByRole('link', { name: 'New proposal' })).toHaveCount(0);
      await page.goto(`${e2eEnv.baseUrl}/configurations?tab=events`);
      await page.getByRole('button', { name: `Edit: ${event.name}`, exact: true }).click();
      await page.getByLabel('First day of the assembly').fill(dayFromNow(90));
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);

      // A National Organisation submits on a phone.
      await phone.reload();
      await phone.getByRole('link', { name: 'New proposal' }).click();
      await phone.getByLabel('Title').fill('More days for documents');
      await phone.getByLabel('Current text').fill('Documents are sent 30 days before.');
      await phone.getByLabel('Proposed text').fill('Documents are sent 40 days before.');
      await phone.getByRole('tab', { name: 'Explanation' }).click();
      await phone.getByLabel('Reasons').fill('Sections need time to read them.');
      await expectNoSidewaysScroll(phone);
      await assertWcagAA(phone, 'New proposal on a phone');
      await phone.getByRole('button', { name: 'Submit' }).click();
      await expect(phone.getByText('Your proposal has been received')).toBeVisible();

      // The team sends it back, and publishes it after the change.
      await page.goto(listUrl);
      await assertWcagAA(page, 'Proposals for the team');
      await page.getByRole('link', { name: 'More days for documents' }).click();
      await page.getByLabel('Message to the submitter').fill('Please add the article number.');
      await assertWcagAA(page, 'Checking a proposal');
      await page.getByRole('button', { name: 'Send back' }).click();
      await expect(page.getByText('To be changed')).toBeVisible();
      await phone.reload();
      await expect(phone.getByText('Please add the article number.')).toBeVisible();
      await phone.getByRole('link', { name: 'Edit' }).click();
      await phone.getByLabel('Title').fill('Article 37: more days for documents');
      await phone.getByRole('button', { name: 'Submit' }).click();
      await expect(phone.getByText('Your proposal has been received')).toBeVisible();
      await page.reload();
      await page.getByRole('button', { name: 'Publish', exact: true }).click();
      await expect(page.getByText('The proposal is published.')).toBeVisible();

      // Everybody sees what changes, and can propose an amendment.
      await phone.reload();
      await expect(phone.locator('del')).toHaveText('30');
      await expect(phone.locator('ins')).toHaveText('40');
      await expect(phone.getByText('Majority:')).toBeVisible();
      await expectNoSidewaysScroll(phone);
      await assertWcagAA(phone, 'Proposal on a phone');
      const proposalUrl = phone.url();
      await phone.getByRole('link', { name: 'Propose an amendment' }).click();
      await phone.getByLabel('Title').fill('Not 40 but 45');
      await phone.getByLabel('Text with the amendment').fill('Documents are sent 45 days before.');
      await phone.getByRole('tab', { name: 'Explanation' }).click();
      await phone
        .getByRole('dialog')
        .getByLabel('Reasons')
        .fill('A round number of weeks is not needed.');
      await phone.getByRole('button', { name: 'Submit' }).click();
      await expect(phone.getByText('Your proposal has been received')).toBeVisible();
      await page.goto(phone.url());
      await page.getByRole('button', { name: 'Publish', exact: true }).click();
      await expect(page.getByText('The proposal is published.')).toBeVisible();
      await phone.goto(proposalUrl);
      await expect(phone.getByRole('link', { name: 'Not 40 but 45' })).toBeVisible();

      // Onto the agenda, to a vote with the right majority, and decided.
      await page.goto(proposalUrl);
      await page.getByRole('button', { name: 'Add to the agenda' }).click();
      await expect(page.getByText('The proposal is on the agenda.')).toBeVisible();
      await page.getByRole('button', { name: 'Create the vote' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Create' }).click();
      await page.waitForURL(/\/voting\/[^/]+\/manage/);
      sessionId = page.url().split('/').at(-2);
      const { body: session } = await adminClient.get<{
        name: string;
        quorumRule: string;
        ballots: { majority: { id: string }; options: { text: string }[] }[];
      }>(`/api/v1/voting-sessions/${sessionId}`);
      expect(session.quorumRule).toBe('HALF_OF_SEATS');
      expect(session.ballots).toHaveLength(1);
      expect(session.ballots[0]?.majority.id).toBe('TWO_THIRDS');

      await page.goto(proposalUrl);
      await expect(page.getByRole('link', { name: 'Open the vote' })).toBeVisible();
      await page.getByLabel('Decision').selectOption('ADOPTED');
      await phone.goto(listUrl);
      await expect(phone.getByRole('main').getByText('Adopted')).toBeVisible();
      await expectNoSidewaysScroll(phone);
      await assertWcagAA(phone, 'Proposals on a phone');

      await page.goto(`${e2eEnv.baseUrl}/agenda?event=${event.id}`);
      await page
        .getByRole('heading', { level: 3, name: session.name, exact: true })
        .getByRole('link', { name: session.name, exact: true })
        .click();
      const item = page.getByRole('dialog', { name: session.name, exact: true });
      const proposal = item.getByRole('link', { name: /Proposal: .*Article 37: more days/ });
      await expect(proposal).toBeVisible();
      await expect(proposal).toHaveAttribute('href', new URL(proposalUrl).pathname);
    } finally {
      await phoneContext.close();
      // An event with published proposals cannot be deleted.
      await adminClient.post(`/api/v1/events/${event.id}/archive`);
      if (sessionId) await deleteVotingSession(adminClient, sessionId);
    }
  });

  test('T1-F37-02: An admin changes a deadline, and it counts immediately @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const event = await createEvent(adminClient);
    await withConfigBackup(adminClient, async () => {
      try {
        await adminClient.put(`/api/v1/events/${event.id}`, {
          name: event.name,
          startsOn: dayFromNow(20),
        });
        await loginAs(page, PERSONAS.admin.id);
        await page.goto(`${e2eEnv.baseUrl}/proposals?event=${event.id}`);
        const openSchedule = page.getByRole('button', { name: 'Full deadline schedule' });
        const schedule = page.getByRole('dialog', { name: /Deadlines for the assembly/ });
        await expect(page.getByText('Closed since')).toBeVisible();
        await expect(schedule).toBeHidden();
        await openSchedule.click();
        await expect(schedule.getByText('Closed since')).toHaveCount(2);
        await schedule.getByRole('button', { name: 'Close dialog', exact: true }).click();
        await expect(openSchedule).toBeFocused();

        await page.goto(`${e2eEnv.baseUrl}/configurations?tab=assembly`);
        const days = page.getByLabel('National Organisations, and all other proposals: submit');
        await expect(days).toHaveValue('31');
        await assertWcagAA(page, 'Assembly rules');
        await days.fill('11');
        await page
          .getByLabel('National Organisations, and all other proposals: publish')
          .fill('10');
        await page.getByRole('button', { name: 'Save changes' }).click();
        await expect(page.getByText('saved', { exact: false }).first()).toBeVisible();

        await page.goto(`${e2eEnv.baseUrl}/proposals?event=${event.id}`);
        await expect(page.getByText('Closed since')).toHaveCount(0);
        await openSchedule.click();
        await expect(schedule.getByText('Closed since')).toHaveCount(1);
      } finally {
        await adminClient.delete(`/api/v1/events/${event.id}`);
      }
    });
  });
});
