import type { VotingSessionDto } from '../fixtures/index.js';
import {
  AT_LEAST_TWO_THIRDS,
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
  withMajority,
} from '../fixtures/index.js';

test.describe('Tier 4 — S06: Statutory FORM_PUBLIC Open Vote with Exact-Fraction Edge Cases & Ties', () => {
  test('S06: RELATIVE tie, SIMPLE 50% tie, TWO_THIRDS 4/6 exact win, and public voter breakdown on mobile @m2 @a11y @zero-3p @bug-fix', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('s06');
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');
    const deClient = await clientAs('restrictedUser');

    const session = await createVotingSession(adminClient, {
      name: `OpenRollCall ${runId}`,
      type: 'FORM_PUBLIC',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
      scrutineers: [PERSONAS.scrutineer.id],
    });
    await withMajority(adminClient, AT_LEAST_TWO_THIRDS, () =>
      scrutClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [
          { text: `B1 RelTie ${runId}`, majorityType: 'RELATIVE', options: ['A', 'B'] },
          { text: `B2 Simple50 ${runId}`, majorityType: 'SIMPLE', options: ['A', 'B'] },
          {
            text: `B3 TwoThirds ${runId}`,
            majorityType: AT_LEAST_TWO_THIRDS.id,
            options: ['A', 'B'],
          },
        ],
      }),
    );
    await scrutClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
      voters: [
        {
          voterIdentifier: `NL-${runId}`,
          label: `ESN Netherlands ${runId}`,
          weight: 2,
          holderUserId: PERSONAS.delegateNL.id,
        },
        {
          voterIdentifier: `IT-${runId}`,
          label: `ESN Italy ${runId}`,
          weight: 2,
          holderUserId: PERSONAS.delegateIT.id,
        },
        {
          voterIdentifier: `DE-${runId}`,
          label: `ESN Germany ${runId}`,
          weight: 2,
          holderUserId: PERSONAS.restrictedUser.id,
        },
      ],
    });
    await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
      endsAt: futureIso(20),
      timezone: 'Europe/Brussels',
      sendOpenEmail: false,
    });

    const d = await scrutClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
    const [b1, b2, b3] = d.body.ballots ?? [];
    const nlT = d.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateNL.id)?.id;
    const itT = d.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateIT.id)?.id;
    const deT = d.body.tickets?.find((t) => t.holderUserId === PERSONAS.restrictedUser.id)?.id;

    await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
      ticketId: nlT,
      idempotencyKey: `nl-${runId}`,
      choices: [
        { ballotId: b1?.id, optionId: b1?.options[0]?.id },
        { ballotId: b2?.id, optionId: b2?.options[0]?.id },
        { ballotId: b3?.id, optionId: b3?.options[0]?.id },
      ],
    });
    await itClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
      ticketId: itT,
      idempotencyKey: `it-${runId}`,
      choices: [
        { ballotId: b1?.id, optionId: b1?.options[1]?.id },
        { ballotId: b2?.id, optionId: b2?.options[1]?.id },
        { ballotId: b3?.id, optionId: b3?.options[0]?.id },
      ],
    });
    await deClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
      ticketId: deT,
      idempotencyKey: `de-${runId}`,
      choices: [
        { ballotId: b1?.id, optionId: null },
        { ballotId: b2?.id, optionId: null },
        { ballotId: b3?.id, optionId: b3?.options[1]?.id },
      ],
    });

    await scrutClient.post(`/api/v1/voting-sessions/${session.id}/stop`);
    await scrutClient.post(`/api/v1/voting-sessions/${session.id}/publish-results`);

    const nlCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const nlPage = await nlCtx.newPage();
    const nlGuard = attachZeroThirdPartyGuard(nlPage);

    try {
      await loginAs(nlPage, PERSONAS.delegateNL.id);
      await nlPage.goto(`${e2eEnv.baseUrl}/voting/${session.id}`);
      await expect(nlPage.getByText(`B1 RelTie ${runId}`)).toBeVisible();
      await expect(nlPage.getByText(`B3 TwoThirds ${runId}`)).toBeVisible();
      await assertWcagAA(nlPage, 'S06 Public Results Mobile');
      expect(
        await nlPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      ).toBe(true);

      const res = await nlClient.get<{ ballots: Array<{ winnerOptionId: string | null }> }>(
        `/api/v1/voting-sessions/${session.id}/results`,
      );
      expect(res.body.ballots[0]?.winnerOptionId).toBeNull();
      expect(res.body.ballots[1]?.winnerOptionId).toBeNull();
      expect(res.body.ballots[2]?.winnerOptionId).toBe(b3?.options[0]?.id);
      expect(res.rawText).toContain(`ESN Netherlands ${runId}`);

      nlGuard.assertNoThirdPartyRequests();
    } finally {
      nlGuard.detach();
      await nlCtx.close();
      await deleteVotingSession(adminClient, session.id);
    }
  });
});
