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
      await page.getByText('Import decisions of earlier assemblies').click();
      await assertWcagAA(page, 'Decisions for the team');
      const download = page.waitForEvent('download');
      await page.getByRole('link', { name: 'Download the template' }).click();
      expect((await readFile(await (await download).path())).length).toBeGreaterThan(1_000);
      await page.getByLabel('Upload a file').setInputFiles({
        name: 'old.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(
          `date,assembly,title,kind,outcome,inFavour,against,text\n14/04/2019,AGM ${run},Membership fee ${run},Internal Rules,Adopted,210,35,The fee is two percent.\n`,
        ),
      });
      await expect(page.getByText('1 decision was added.')).toBeVisible();

      // And adds one by hand.
      await page.getByRole('link', { name: 'Add a decision' }).click();
      await page.getByLabel('What was decided').fill(`President ${run}`);
      await page.getByLabel('Assembly').fill(`AGM ${run}`);
      await page.getByLabel('Date').fill('2018-04-21');
      await page.getByLabel('Kind').selectOption('Election');
      await page.getByLabel('Result in words').fill('Elected: Ana Example');
      await assertWcagAA(page, 'New decision');
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(page.getByRole('heading', { name: `President ${run}` })).toBeVisible();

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
      await adminClient.post(`/api/v1/voting-sessions/${vote.id}/voters`, {
        voters: [{ voterIdentifier: 'NL', label: 'ESN Netherlands' }],
      });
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
      await phone.getByRole('button', { name: 'Filters' }).click();
      await phone.getByLabel('Year').selectOption('2019');
      await expect(phone.getByText('1 decision', { exact: true })).toBeVisible();
      await assertWcagAA(phone, 'Decisions on a phone');
      await phone.getByRole('link', { name: `Membership fee ${run}` }).click();
      await expect(phone.getByText('The fee is two percent.')).toBeVisible();
      await expect(phone.getByText('210')).toBeVisible();
      await assertWcagAA(phone, 'Decision on a phone');

      // The team leaves the vote out, for example because it was a test.
      await page.reload();
      await page.getByRole('link', { name: `Budget ${run}` }).click();
      await expect(page.getByText('Adopted')).toHaveCount(2);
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
