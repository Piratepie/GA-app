import { readFile } from 'node:fs/promises';
import {
  assertWcagAA,
  createEvent,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  loginAs,
  loginViaCasUI,
  openInRoom,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

const PHONE = { width: 360, height: 740 };

test.describe('Tier 1 — F44: Register of decisions', () => {
  test('T1-F44-01: Old decisions are imported, and a published vote joins them @m6 @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    test.setTimeout(90_000);
    const run = uniqueRunId('decision');
    const event = await createEvent(adminClient);
    const vote = await createVotingSession(adminClient, {
      name: `Vote ${run}`,
      type: 'IMMEDIATE',
      eventId: event.id,
      publishedSince: new Date().toISOString(),
    });
    const phoneContext = await browser.newContext({ viewport: PHONE, hasTouch: true });
    const url = `${e2eEnv.baseUrl}/decisions`;
    try {
      const phone = await phoneContext.newPage();
      await Promise.all([
        loginAs(page, PERSONAS.admin.id),
        loginViaCasUI(phone, PERSONAS.dashMgr.id),
      ]);

      // The team fills in the template and uploads it.
      await page.goto(url);
      const importTitle = 'Import decisions of earlier assemblies';
      await page.getByRole('button', { name: 'Import decisions', exact: true }).click();
      const importDialog = page.getByRole('dialog', { name: importTitle, exact: true });
      await assertWcagAA(page, 'Import decisions for the team');
      const download = page.waitForEvent('download');
      await importDialog.getByRole('link', { name: 'Download the template' }).click();
      expect((await readFile(await (await download).path())).length).toBeGreaterThan(1_000);
      await importDialog.getByLabel('Upload a file').setInputFiles({
        name: 'old.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(
          `date,assembly,title,kind,outcome,inFavour,against,text\n14/04/2019,AGM ${run},Membership fee ${run},Internal Rules,Adopted,210,35,The fee is two percent.\n`,
        ),
      });
      await expect(importDialog.getByText('1 decision was added.')).toBeVisible();
      await importDialog.getByRole('button', { name: 'Close dialog', exact: true }).click();

      // And adds one by hand.
      await page.getByRole('link', { name: 'Add a decision' }).click();
      const form = page.getByRole('dialog', { name: 'Add a decision' });
      await form.getByLabel('What was decided').fill(`President ${run}`);
      await form.getByRole('combobox', { name: 'Assembly', exact: true }).fill(`AGM ${run}`);
      await form.getByLabel('Date').fill('2018-04-21');
      await form.getByLabel('Kind').selectOption('Election');
      await form.getByLabel('Result in words').fill('Elected: Ana Example');
      await form.getByRole('tab', { name: 'Text, vote counts and source' }).click();
      await form.getByLabel('Text that was decided on').fill('The term begins in July.');
      const minutes = form.getByLabel('Link to the minutes', { exact: true });
      const save = form.getByRole('button', { name: 'Save changes', exact: true });
      const decisionTab = form.getByRole('tab', { name: 'Decision', exact: true });
      await minutes.fill('not a link');
      await decisionTab.click();
      await assertWcagAA(page, 'New decision');

      // Invalid supporting details can be corrected even when another tab was active.
      await save.click();
      await expect(minutes).toBeFocused();
      await minutes.fill('https://example.org/minutes');
      await decisionTab.click();
      await save.click();
      await expect(page.getByRole('heading', { name: `President ${run}` })).toBeVisible();
      await expect(page.getByText('The term begins in July.')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Open the minutes or source' })).toHaveAttribute(
        'href',
        'https://example.org/minutes',
      );

      // A vote is not there before its results are published.
      await adminClient.put(`/api/v1/voting-sessions/${vote.id}/ballots`, {
        ballots: [
          {
            text: `Budget ${run}`,
            majorityType: 'SIMPLE',
            isApproval: true,
            options: ['In favour', 'Against'],
          },
        ],
      });
      await adminClient.post(`/api/v1/seat-lists/${event.id}/seats`, {
        voters: [{ voterIdentifier: 'NL', label: 'ESN Netherlands' }],
      });
      await openInRoom(adminClient, vote.id);
      const { body: session } = await adminClient.get<{
        ballots: { id: string; options: { id: string }[] }[];
      }>(`/api/v1/voting-sessions/${vote.id}`);
      const ballot = session.ballots[0];
      await page.goto(`${url}?search=${run}`);
      await expect(page.getByText('2 decisions')).toBeVisible();
      await expect(page.getByLabel('Year')).toBeHidden();
      await adminClient.post(`/api/v1/voting-sessions/${vote.id}/immediate-results`, {
        publish: true,
        ballotCounts: [
          { ballotId: ballot?.id, optionWeights: { [ballot?.options[0]?.id ?? '']: 1 } },
        ],
      });

      // Everybody finds it on a phone, under "More".
      await phone.goto(`${e2eEnv.baseUrl}/dashboard`);
      await phone.getByRole('button', { name: 'More' }).click();
      await phone.getByRole('link', { name: 'Decisions' }).click();
      await phone.getByLabel('Search').fill(run);
      await expect(phone.getByText('3 decisions')).toBeVisible();
      await expect(phone.getByRole('link', { name: 'Add a decision' })).toHaveCount(0);
      await phone.getByRole('button', { name: 'Filters', exact: true }).click();
      const filters = phone.getByRole('dialog', { name: 'Filters' });
      await filters.getByLabel('Year').selectOption('2019');
      await filters.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(phone.getByText('1 decision', { exact: true })).toBeVisible();
      await assertWcagAA(phone, 'Decisions on a phone');
      await phone.getByRole('link', { name: `Membership fee ${run}` }).click();
      await expect(phone.getByText('The fee is two percent.')).toBeVisible();
      await expect(phone.getByText('210')).toBeVisible();
      await assertWcagAA(phone, 'Decision on a phone');

      // The team leaves the vote out, for example because it was a test.
      await page.reload();
      await page.getByRole('link', { name: `Budget ${run}` }).click();
      await expect(page.getByRole('heading', { level: 1, name: `Budget ${run}` })).toBeVisible();
      await expect(page.getByText('Adopted', { exact: true })).toBeVisible();
      await assertWcagAA(page, 'Decision with a vote');
      await page.getByRole('switch', { name: 'Show this vote in the register' }).click();
      await expect(page.getByText('Not in the register')).toBeVisible();
      await phone.goto(`${url}?search=${run}`);
      await expect(phone.getByText('2 decisions')).toBeVisible();
    } finally {
      await phoneContext.close();
      const { body } = await adminClient.get<{ decisions: { id: string; source: string }[] }>(
        `/api/v1/decisions?search=${run}`,
      );
      for (const { id } of body.decisions.filter((entry) => entry.source === 'PAST')) {
        await adminClient.delete(`/api/v1/decisions/${id}`);
      }
      await deleteVotingSession(adminClient, vote.id);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
