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
  signOut,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F61: From the list of votes to the ballot', () => {
  test('T1-F61-01: The name opens a vote, and with one seat there is nothing to choose @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const runId = uniqueRunId('seat');
    const session = await createVotingSession(adminClient, {
      name: `Budget ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
    });
    const path = `/api/v1/voting-sessions/${session.id}`;
    const seat = (label: string, holderUserId: string) => ({
      voterIdentifier: `${label}-${runId}`,
      label: `${label} ${runId}`,
      weight: 3,
      holderUserId,
    });
    try {
      const prepared = [
        await adminClient.put(`${path}/ballots`, {
          ballots: [{ text: 'The budget', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
        }),
        await adminClient.post(`/api/v1/seat-lists/${session.id}/seats`, {
          voters: [
            seat('Netherlands', PERSONAS.delegateNL.id),
            seat('Italy', PERSONAS.delegateIT.id),
            seat('Malta', PERSONAS.delegateIT.id),
          ],
        }),
        await adminClient.post(`${path}/start`, {
          endsAt: futureIso(20),
          timezone: 'Europe/Brussels',
          sendOpenEmail: false,
        }),
      ];
      expect(prepared.map(({ status }) => status)).toEqual([200, 201, 200]);

      await loginAs(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/voting`);
      await expect(page.getByRole('link', { name: `Vote now: Budget ${runId}` })).toBeVisible();
      // The vote says for which seat, before somebody opens it
      await expect(page.getByRole('main').getByText(`Netherlands ${runId}`)).toBeVisible();
      await page.getByRole('link', { name: `Budget ${runId}`, exact: true }).click();
      await expect(page).toHaveURL(`${e2eEnv.baseUrl}/voting/${session.id}`);
      await expect(
        page.getByText(`You are voting for Netherlands ${runId} · 33.333% of all votes`),
      ).toBeVisible();
      await expect(page.getByRole('button', { name: `Netherlands ${runId}` })).toHaveCount(0);
      await assertWcagAA(page, 'Ballot with one seat');
      await page.goto(`${e2eEnv.baseUrl}/profile`);
      await signOut(page);
      await page.waitForURL('**/auth');

      // Who holds two seats still has to choose
      await loginAs(page, PERSONAS.delegateIT.id);
      await page.goto(`${e2eEnv.baseUrl}/voting/${session.id}`);
      for (const label of ['Italy', 'Malta']) {
        await expect(page.getByRole('button', { name: `${label} ${runId}` })).toBeVisible();
      }

      // Who has no seat sees the same choices as the voters, with abstaining
      await page.context().clearCookies();
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/voting/${session.id}`);
      await expect(page.getByText('You do not hold a seat in this vote.')).toBeVisible();
      for (const choice of ['Yes', 'No', 'Abstain']) {
        await expect(page.getByRole('listitem').filter({ hasText: choice }).first()).toBeVisible();
      }
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F61-02: The voting screen leaves out votes of earlier assemblies, and searching finds them @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const runId = uniqueRunId('simplevotes');
    const [current, earlier] = await Promise.all([
      createEvent(adminClient, `Current ${runId}`),
      createEvent(adminClient, `Earlier ${runId}`),
    ]);
    const vote = { type: 'FORM_SECRET', publishedSince: new Date().toISOString() };
    const votes = await Promise.all([
      createVotingSession(adminClient, { ...vote, eventId: current.id, name: `Now ${runId}` }),
      createVotingSession(adminClient, { ...vote, eventId: earlier.id, name: `Old ${runId}` }),
    ]);
    try {
      const started = await adminClient.put(`/api/v1/events/${current.id}`, {
        name: current.name,
        startsOn: new Date().toISOString().slice(0, 10),
      });
      expect(started.status).toBe(200);

      await loginAs(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/voting`);
      const main = page.getByRole('main');
      await expect(main.getByText(current.name)).toBeVisible();
      await expect(main.getByRole('link', { name: `Now ${runId}` })).toBeVisible();
      await expect(main.getByRole('link', { name: `Old ${runId}` })).toHaveCount(0);
      await expect(page.getByLabel('Search')).toHaveCount(0);
      await assertWcagAA(page, 'Votes of the current assembly');

      await page.getByRole('button', { name: 'More actions' }).click();
      await page.getByRole('link', { name: 'Search all votes' }).click();
      await page.getByLabel('Search').fill(`Old ${runId}`);
      await expect(main.getByRole('link', { name: `Now ${runId}` })).toHaveCount(0);
      await main.getByRole('link', { name: `Old ${runId}` }).click();
      await expect(page.getByRole('heading', { name: `Old ${runId}` })).toBeVisible();

      // A link from when the filters were on the voting screen itself
      await page.goto(`${e2eEnv.baseUrl}/voting?eventId=${earlier.id}`);
      await expect(page).toHaveURL(`${e2eEnv.baseUrl}/voting/search?eventId=${earlier.id}`);
    } finally {
      for (const { id } of votes) await deleteVotingSession(adminClient, id);
      for (const { id } of [current, earlier]) await adminClient.delete(`/api/v1/events/${id}`);
    }
  });

  test('T1-F61-03: The list asks the server nothing more for each vote @ui', async ({
    adminClient,
    page,
  }) => {
    const runId = uniqueRunId('list');
    const session = await createVotingSession(adminClient, {
      name: `Roll call ${runId}`,
      type: 'ROLL_CALL',
      publishedSince: new Date().toISOString(),
    });
    const perVote: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes(`/voting-sessions/${session.id}`)) perVote.push(request.url());
    });
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/voting`);
      await expect(page.getByRole('link', { name: `Roll call ${runId}` })).toBeVisible();
      await page.waitForLoadState('load');
      await page.waitForTimeout(1_000);
      expect(perVote).toEqual([]);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });
});
