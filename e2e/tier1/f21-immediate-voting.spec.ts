import type { VotingSessionDto } from '../fixtures/index.js';
import {
  AT_LEAST_TWO_THIRDS,
  assertWcagAA,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  parseXlsxBuffer,
  test,
  uniqueRunId,
  withMajority,
} from '../fixtures/index.js';

async function setupImmediateSession(
  adminClient: Parameters<typeof createVotingSession>[0],
  runId: string,
  majorityType = 'SIMPLE',
  weights: [number, number, number] = [10, 20, 30],
) {
  const session = await createVotingSession(adminClient, {
    name: `Immediate ${runId}`,
    type: 'IMMEDIATE',
    isWeighted: true,
    publishedSince: new Date().toISOString(),
    scrutineers: [PERSONAS.scrutineer.id],
  });
  expect(
    (
      await withMajority(adminClient, AT_LEAST_TWO_THIRDS, () =>
        adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
          ballots: [{ text: `Show of Hands ${runId}`, majorityType, options: ['Yes', 'No'] }],
        }),
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          {
            voterIdentifier: `I1-${runId}`,
            label: `S1 ${runId}`,
            weight: weights[0],
            holderUserId: PERSONAS.delegateNL.id,
          },
          {
            voterIdentifier: `I2-${runId}`,
            label: `S2 ${runId}`,
            weight: weights[1],
            holderUserId: PERSONAS.delegateIT.id,
          },
          {
            voterIdentifier: `I3-${runId}`,
            label: `S3 ${runId}`,
            weight: weights[2],
            holderUserId: PERSONAS.restrictedUser.id,
          },
        ],
      })
    ).status,
  ).toBe(201);

  const d = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
  const b = d.body.ballots?.[0];
  return {
    session: d.body,
    ballotId: b?.id ?? '',
    yesId: b?.options[0]?.id ?? '',
    noId: b?.options[1]?.id ?? '',
    ticketIds: (d.body.tickets ?? []).map((t) => t.id),
  };
}

test.describe('Tier 1 — F21: IMMEDIATE Voting (In-Room Show of Hands)', () => {
  test('T1-F21-01: Assigned scrutineer saves draft IMMEDIATE tally without publishing to members @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('imm1');
    const scrutClient = await clientAs('scrutineer');
    const delClient = await clientAs('delegateNL');
    const { session, ballotId, yesId, noId, ticketIds } = await setupImmediateSession(
      adminClient,
      runId,
    );

    try {
      const saveDraft = await scrutClient.post(
        `/api/v1/voting-sessions/${session.id}/immediate-results`,
        {
          publish: false,
          participantSeatIds: ticketIds.slice(0, 2),
          ballotCounts: [
            {
              ballotId,
              optionWeights: { [yesId]: 20, [noId]: 10 },
              abstainWeight: 0,
            },
          ],
        },
      );
      expect(saveDraft.status).toBe(200);

      const scrutPreview = await scrutClient.get(`/api/v1/voting-sessions/${session.id}/results`);
      expect(scrutPreview.status).toBe(200);

      const delAttempt = await delClient.get(`/api/v1/voting-sessions/${session.id}/results`);
      expect(delAttempt.status).toBe(403);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F21-02: Scrutineer updates draft IMMEDIATE counts and publishes to members @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('imm2');
    const scrutClient = await clientAs('scrutineer');
    const delClient = await clientAs('delegateNL');
    const { session, ballotId, yesId, noId, ticketIds } = await setupImmediateSession(
      adminClient,
      runId,
    );

    try {
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/immediate-results`, {
            publish: true,
            participantSeatIds: ticketIds,
            ballotCounts: [
              {
                ballotId,
                optionWeights: { [yesId]: 35, [noId]: 15 },
                abstainWeight: 10,
              },
            ],
          })
        ).status,
      ).toBe(200);

      const results = await delClient.get<{
        absentWeight: number;
        ballots: Array<{ validWeight: number; abstainWeight: number; winnerOptionId: string }>;
      }>(`/api/v1/voting-sessions/${session.id}/results`);
      expect(results.status).toBe(200);
      expect(results.body.absentWeight).toBe(0);
      expect(results.body.ballots[0]?.validWeight).toBe(50);
      expect(results.body.ballots[0]?.abstainWeight).toBe(10);
      expect(results.body.ballots[0]?.winnerOptionId).toBe(yesId);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F21-03: Admin publishes IMMEDIATE results with exact-fraction threshold of at least two thirds (66/99) @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('imm3');
    const { session, ballotId, yesId, noId, ticketIds } = await setupImmediateSession(
      adminClient,
      runId,
      AT_LEAST_TWO_THIRDS.id,
      [33, 33, 33],
    );

    try {
      const pub = await adminClient.post(
        `/api/v1/voting-sessions/${session.id}/immediate-results`,
        {
          publish: true,
          participantSeatIds: ticketIds,
          ballotCounts: [
            {
              ballotId,
              optionWeights: { [yesId]: 66, [noId]: 33 },
              abstainWeight: 0,
            },
          ],
        },
      );
      expect(pub.status).toBe(200);

      const res = await adminClient.get<{ ballots: Array<{ winnerOptionId: string | null }> }>(
        `/api/v1/voting-sessions/${session.id}/results`,
      );
      expect(res.status).toBe(200);
      expect(res.body.ballots[0]?.winnerOptionId).toBe(yesId);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F21-04: Published IMMEDIATE session exports Results .xlsx via ExcelJS @m2 @excel', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('imm4');
    const scrutClient = await clientAs('scrutineer');
    const { session, ballotId, yesId, noId, ticketIds } = await setupImmediateSession(
      adminClient,
      runId,
    );

    try {
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/immediate-results`, {
            publish: true,
            participantSeatIds: ticketIds,
            ballotCounts: [
              { ballotId, optionWeights: { [yesId]: 40, [noId]: 20 }, abstainWeight: 0 },
            ],
          })
        ).status,
      ).toBe(200);

      const dl = await scrutClient.downloadBinary(
        `/api/v1/voting-sessions/${session.id}/results/export`,
      );
      expect(dl.status).toBe(200);
      const wb = await parseXlsxBuffer(dl.buffer);
      expect(JSON.stringify(wb.sheets)).toContain(`Show of Hands ${runId}`);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F21-05: UI IMMEDIATE voting cockpit allows entering counts and publishing results @m2 @ui', async ({
    adminClient,
    browser,
  }) => {
    const runId = uniqueRunId('immui');
    const { session } = await setupImmediateSession(adminClient, runId);

    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await loginAs(page, PERSONAS.scrutineer.id);
      await page.goto(`${e2eEnv.baseUrl}/voting/${session.id}/manage`);
      await expect(page.getByText(`Show of Hands ${runId}`)).toBeVisible();
      await page.getByRole('button', { name: /save & publish|publish/i }).click();
      await page.goto(`${e2eEnv.baseUrl}/voting/${session.id}`);
      await expect(page.getByText(`Show of Hands ${runId}`)).toBeVisible();
    } finally {
      await context.close();
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F21-06: UI records the choice of each seat with the keyboard and names the voters in the results @m2 @ui', async ({
    adminClient,
    browser,
  }) => {
    const runId = uniqueRunId('immseat');
    const { session } = await setupImmediateSession(adminClient, runId);
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await loginAs(page, PERSONAS.scrutineer.id);
      await page.goto(`${e2eEnv.baseUrl}/voting/${session.id}/manage`);
      await page.getByRole('switch', { name: 'Write down how each seat votes' }).click();
      const seat = (number: number) =>
        page.getByRole('group', { name: new RegExp(`S${number} ${runId}`) });

      // S1 (10 votes): yes, S2 (20 votes): abstain, both from the keyboard. S3 (30 votes): no.
      await seat(1).getByRole('radio', { name: 'Yes' }).focus();
      await page.keyboard.press('1');
      await page.keyboard.press('3');
      await expect(seat(1).getByRole('radio', { name: 'Yes' })).toBeChecked();
      await expect(seat(2).getByRole('radio', { name: 'Abstain' })).toBeChecked();
      await page.getByRole('button', { name: 'No', exact: true }).click();
      await expect(seat(3).getByRole('radio', { name: 'No' })).toBeChecked();
      await assertWcagAA(page, 'Show of hands per seat');

      await page.getByRole('button', { name: 'Save draft' }).click();
      await expect(page.getByText('Draft saved.')).toBeVisible();
      await page.reload();
      await expect(seat(2).getByRole('radio', { name: 'Abstain' })).toBeChecked();

      await page.getByRole('button', { name: 'Save & publish' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Save & publish' }).click();
      await expect(page.getByText('Chosen: No')).toBeVisible();
      const voters = page.getByRole('button', { name: 'How each seat voted' });
      await expect(page.getByText(`S3 ${runId}`, { exact: true })).toHaveCount(0);
      await voters.click();
      const voterList = page.getByRole('dialog', { name: 'How each seat voted' });
      await expect(voterList.getByText(`S3 ${runId}`, { exact: true })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(voters).toBeFocused();
    } finally {
      await context.close();
      await deleteVotingSession(adminClient, session.id);
    }
  });
});
