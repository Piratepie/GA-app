import type { VotingSessionDto } from '../fixtures/index.js';
import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  readCheckInCode,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 4 — S05: Plenary Roll Call (Rotating QR) + In-Room IMMEDIATE Vote', () => {
  test('S05: Roll Call QR check-in + manual override, followed by IMMEDIATE show-of-hands publish & Bug #1 guard @m2 @a11y @zero-3p @bug-fix', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('s05');
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');

    const rc = await createVotingSession(adminClient, {
      name: `PlenaryRC ${runId}`,
      type: 'ROLL_CALL',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
      scrutineers: [PERSONAS.scrutineer.id],
    });
    await scrutClient.post(`/api/v1/voting-sessions/${rc.id}/voters`, {
      voters: [
        {
          voterIdentifier: `NL-${runId}`,
          label: `NL ${runId}`,
          weight: 1,
          holderUserId: PERSONAS.delegateNL.id,
        },
        {
          voterIdentifier: `IT-${runId}`,
          label: `IT ${runId}`,
          weight: 1,
          holderUserId: PERSONAS.delegateIT.id,
        },
      ],
    });

    const imm = await createVotingSession(adminClient, {
      name: `PlenaryImm ${runId}`,
      type: 'IMMEDIATE',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
      scrutineers: [PERSONAS.scrutineer.id],
    });
    await scrutClient.put(`/api/v1/voting-sessions/${imm.id}/ballots`, {
      ballots: [{ text: `HandsMotion ${runId}`, majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
    });
    await scrutClient.post(`/api/v1/voting-sessions/${imm.id}/voters`, {
      voters: [
        {
          voterIdentifier: `NL-${runId}`,
          label: `NL ${runId}`,
          weight: 1,
          holderUserId: PERSONAS.delegateNL.id,
        },
        {
          voterIdentifier: `IT-${runId}`,
          label: `IT ${runId}`,
          weight: 1,
          holderUserId: PERSONAS.delegateIT.id,
        },
      ],
    });

    const scrutCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const scrutPage = await scrutCtx.newPage();
    const scrutGuard = attachZeroThirdPartyGuard(scrutPage);

    const nlCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const nlPage = await nlCtx.newPage();
    const nlGuard = attachZeroThirdPartyGuard(nlPage);

    try {
      await loginAs(scrutPage, PERSONAS.scrutineer.id);
      await scrutPage.goto(`${e2eEnv.baseUrl}/voting/${rc.id}/manage`);
      await expect(scrutPage.getByText('Check-in open')).toBeVisible();
      await assertWcagAA(scrutPage, 'S05 Roll Call QR');

      await scrutPage.getByRole('button', { name: 'Check-in code' }).click();
      await scrutPage.getByRole('link', { name: 'Show on projector' }).click();
      await expect(scrutPage.getByRole('heading', { name: rc.name })).toBeVisible();
      // Four digits, because the bell in the menu can also show a number.
      await expect(scrutPage.getByText(/^\d{4}$/)).toBeInViewport({ ratio: 1 });
      await assertWcagAA(scrutPage, 'S05 Roll Call QR on the projector');
      await scrutPage.getByRole('link', { name: 'Close projector' }).click();
      await expect(scrutPage).toHaveURL(/\/manage$/);

      const code = await readCheckInCode(scrutClient, rc.id);
      expect(
        (await nlClient.post(`/api/v1/voting-sessions/${rc.id}/roll-call/check-in`, code)).status,
      ).toBe(200);

      const rcDetail = await scrutClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${rc.id}`);
      const allSeats = (rcDetail.body.tickets ?? []).map((t) => t.id);
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${rc.id}/roll-call/results`, {
            presentSeatIds: allSeats,
            publish: true,
          })
        ).status,
      ).toBe(200);

      // IMMEDIATE show-of-hands
      const immDetail = await scrutClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${imm.id}`,
      );
      const b = immDetail.body.ballots?.[0];
      const immSeats = (immDetail.body.tickets ?? []).map((t) => t.id);

      expect(
        (
          await nlClient.post(`/api/v1/voting-sessions/${imm.id}/immediate-results`, {
            publish: true,
            participantSeatIds: immSeats,
            ballotCounts: [],
          })
        ).status,
      ).toBe(403);

      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${imm.id}/immediate-results`, {
            publish: true,
            participantSeatIds: immSeats,
            ballotCounts: [
              {
                ballotId: b?.id,
                optionWeights: { [b?.options[0]?.id ?? '']: 2, [b?.options[1]?.id ?? '']: 0 },
                abstainWeight: 0,
              },
            ],
          })
        ).status,
      ).toBe(200);

      await loginAs(nlPage, PERSONAS.delegateNL.id);
      await nlPage.goto(`${e2eEnv.baseUrl}/voting/${imm.id}`);
      await expect(nlPage.getByText(`HandsMotion ${runId}`)).toBeVisible();
      await assertWcagAA(nlPage, 'S05 Immediate Results Mobile');

      scrutGuard.assertNoThirdPartyRequests();
      nlGuard.assertNoThirdPartyRequests();
    } finally {
      scrutGuard.detach();
      nlGuard.detach();
      await scrutCtx.close();
      await nlCtx.close();
      await deleteVotingSession(adminClient, rc.id);
      await deleteVotingSession(adminClient, imm.id);
    }
  });
});
