import type { VotingSessionDto } from '../fixtures/index.js';
import {
  assertWcagAA,
  createEvent,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe('Tier 1 — F76: Voting rules of another organisation', () => {
  test('T1-F76-01: An administrator changes how the voting weights are shared @m6 @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const event = await createEvent(adminClient, uniqueRunId('Own weights GA'));
    await adminClient.put(`/api/v1/events/${event.id}`, {
      name: event.name,
      startsOn: futureIso(20 * 24 * 60).slice(0, 10),
    });
    try {
      await withConfigBackup(adminClient, async () => {
        await loginAs(page, PERSONAS.admin.id);
        await page.goto(`${e2eEnv.baseUrl}/configurations?tab=assembly`);
        await page.getByRole('tab', { name: 'Voting', exact: true }).click();
        const share = page.getByLabel('Part of all votes that is shared equally');
        await expect(share).toHaveValue('1');
        await share.fill('3');
        await page
          .getByRole('region', { name: 'Voting weights' })
          .getByLabel('Divided by')
          .fill('4');
        await page.getByRole('button', { name: 'Save changes' }).click();
        await expect(page.getByText('Settings saved.')).toBeVisible();
        await assertWcagAA(page, 'Assembly rules');

        await page.goto(`${e2eEnv.baseUrl}/voting/weights?event=${event.id}`);
        await expect(page.getByText('Of all votes, 3/4 is shared equally')).toBeVisible();
      });
    } finally {
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });

  test('T1-F76-02: An administrator makes a majority, a vote needs it, and the result says so @m6 @ui @wcag', async ({
    adminClient,
    browser,
    clientAs,
    page,
  }) => {
    const runId = uniqueRunId('own');
    const session = await createVotingSession(adminClient, {
      name: `Own majority ${runId}`,
      type: 'FORM_PUBLIC',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
    });
    const needed = 'An option needs at least 3/4 of all votes, also of those who do not vote.';
    const phoneContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    try {
      await withConfigBackup(adminClient, async () => {
        await loginAs(page, PERSONAS.admin.id);
        await page.goto(`${e2eEnv.baseUrl}/configurations?tab=assembly`);
        await page.getByRole('tab', { name: 'Voting', exact: true }).click();
        await page.getByRole('button', { name: 'Add a majority' }).click();
        const own = page.locator('details[open]');
        await own.getByLabel('Which part').fill('3');
        await own.getByLabel('Divided by').fill('4');
        await own.getByLabel('What is needed').selectOption('At least a part');
        await own.getByLabel('Counted over').selectOption('ALL_VOTES');
        await expect(own.getByText(needed)).toBeVisible();

        // A wrong field that is folded away opens again, so that the browser can point at it.
        await own.getByText('New majority').click();
        await expect(own).toHaveCount(0);
        await page.getByRole('button', { name: 'Save changes' }).click();
        await own.getByLabel('Name').fill('Three quarters');
        await page.getByRole('button', { name: 'Save changes' }).click();
        await expect(page.getByText('Settings saved.')).toBeVisible();
        await assertWcagAA(page, 'Majorities');

        await page.goto(`${e2eEnv.baseUrl}/voting/${session.id}/manage`);
        await page.getByRole('tab', { name: /ballots/i }).click();
        await page.getByRole('button', { name: 'Add ballot' }).click();
        await page.getByLabel('Ballot question').fill('Leave the association?');
        await page.getByLabel('Required majority').selectOption('Three quarters');
        await expect(page.getByText(needed)).toBeVisible();
        await page.getByRole('button', { name: 'Save ballot' }).click();
        await expect(page.getByText('Ballots saved.')).toBeVisible();
      });

      // From here the settings no longer have this majority, and the vote still does.
      const seats = [
        { voterIdentifier: 'NL', label: 'NL', weight: 74, holderUserId: PERSONAS.delegateNL.id },
        { voterIdentifier: 'IT', label: 'IT', weight: 26, holderUserId: PERSONAS.delegateIT.id },
      ];
      const path = `/api/v1/voting-sessions/${session.id}`;
      expect((await adminClient.post(`${path}/voters`, { voters: seats })).status).toBe(201);
      const start = { endsAt: futureIso(20), timezone: 'Europe/Brussels', sendOpenEmail: false };
      expect((await adminClient.post(`${path}/start`, start)).status).toBe(200);

      const phone = await phoneContext.newPage();
      await loginAs(phone, PERSONAS.delegateNL.id);
      await phone.goto(`${e2eEnv.baseUrl}/voting/${session.id}`);
      await expect(phone.getByText(needed)).toBeVisible();
      await assertWcagAA(phone, 'Ballot with an own majority');

      const { body } = await adminClient.get<VotingSessionDto>(path);
      const [ballot] = body.ballots ?? [];
      const nl = await clientAs('delegateNL');
      const vote = await nl.post(`${path}/vote`, {
        ticketId: body.tickets?.find((ticket) => ticket.voterIdentifier === 'NL')?.id,
        idempotencyKey: runId,
        choices: [{ ballotId: ballot?.id, optionId: ballot?.options[0]?.id }],
      });
      expect(vote.status).toBe(200);
      expect((await adminClient.post(`${path}/stop`)).status).toBe(200);
      expect((await adminClient.post(`${path}/publish-results`)).status).toBe(200);

      // Nobody voted against, but 74 of 100 is less than three quarters of everybody.
      await phone.reload();
      await expect(phone.getByText('Required majority not reached')).toBeVisible();
      await expect(phone.getByText(`Three quarters. ${needed}`)).toBeVisible();
      await expect(phone.getByRole('cell', { name: '74%' })).toBeVisible();
      await assertWcagAA(phone, 'Result with an own majority');
    } finally {
      await phoneContext.close();
      await deleteVotingSession(adminClient, session.id);
    }
  });
});
