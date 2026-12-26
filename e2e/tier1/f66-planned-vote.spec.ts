import {
  assertWcagAA,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

/** Tomorrow, so that it is in the future in every time zone the browser can have. */
const TOMORROW = new Date(Date.now() + 36 * 60 * 60_000).toISOString().slice(0, 10);

test.describe('Tier 1 — F66: A vote that opens and closes by itself', () => {
  test('T1-F66-01: The team plans a draft, and members can vote as soon as it opens @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    const name = `Planned vote ${uniqueRunId('plan')}`;
    const session = await createVotingSession(adminClient, { name, type: 'FORM_SECRET' });
    const path = `/api/v1/voting-sessions/${session.id}`;
    const member = await browser.newContext();
    try {
      await loginViaCasUI(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/voting/${session.id}/manage`);
      await page.getByText('Open and close at a set time').click();
      await page.getByLabel('Opens at').fill(`${TOMORROW}T12:00`);
      await expect(page.getByLabel('Closes at')).toHaveValue(`${TOMORROW}T12:30`);
      await page.getByLabel('Closes at').fill(`${TOMORROW}T13:00`);
      await assertWcagAA(page, 'Planning a vote');
      await page.getByRole('button', { name: 'Save times' }).click();
      const summary = /Voting opens on .+12:00.+ and closes on .+1:00/;
      await expect(page.getByText(summary)).toBeVisible();
      await expect(page.getByText(/at least one ballot and one voter/)).toBeVisible();

      const prepared = [
        await adminClient.put(`${path}/ballots`, {
          ballots: [{ text: 'The budget', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
        }),
        await adminClient.post(`${path}/voters`, {
          voters: [
            { voterIdentifier: 'NL', label: 'Netherlands', holderUserId: PERSONAS.delegateNL.id },
          ],
        }),
      ];
      expect(prepared.map(({ status }) => status)).toEqual([200, 201]);

      // A draft stays with the team
      const nl = await member.newPage();
      await loginViaCasUI(nl, PERSONAS.delegateNL.id);
      await nl.goto(`${e2eEnv.baseUrl}/voting`);
      await expect(nl.getByRole('heading', { name: 'Voting', level: 1 })).toBeVisible();
      await expect(nl.getByRole('link', { name })).toHaveCount(0);

      await page.reload();
      await expect(page.getByText(/at least one ballot and one voter/)).toHaveCount(0);
      await page.getByRole('button', { name: 'Publish session' }).click();
      await expect(page.getByRole('button', { name: 'Start voting' })).toBeVisible();
      await nl.reload();
      await expect(nl.getByText(/Voting opens on/)).toBeVisible();
      await nl.getByRole('link', { name, exact: true }).click();
      await expect(nl.getByText(summary)).toBeVisible();

      // The page of the member follows by itself
      const plan = await adminClient.put(`${path}/plan`, {
        startsAt: new Date(Date.now() + 3000).toISOString(),
        endsAt: futureIso(20),
      });
      expect(plan.status).toBe(200);
      await expect(nl.getByText('You are voting for Netherlands')).toBeVisible({ timeout: 75_000 });
      await expect(page.getByText('0 of 1 voted')).toBeVisible();
    } finally {
      await member.close();
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F66-02: The form of a vote can publish it later @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const name = `Later vote ${uniqueRunId('later')}`;
    await loginViaCasUI(page, PERSONAS.admin.id);
    await page.goto(`${e2eEnv.baseUrl}/voting`);
    await page.getByRole('button', { name: 'New voting session' }).click();
    await page.getByLabel('Name', { exact: true }).fill(name);
    await expect(page.getByLabel('Visibility')).toHaveValue('draft');
    await page.getByLabel('Visibility').selectOption('date');
    await page.getByLabel('Publish at').fill(`${TOMORROW}T09:00`);
    await assertWcagAA(page, 'Form of a vote with a publication time');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page).toHaveURL(/\/manage$/);
    await expect(page.getByText(/Members will see this session from .+9:00/)).toBeVisible();
    const id = page.url().split('/').at(-2) ?? '';
    await deleteVotingSession(adminClient, id);
  });
});
