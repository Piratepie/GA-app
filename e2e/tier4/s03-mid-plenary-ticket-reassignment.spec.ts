import type { VotingSessionDto } from '../fixtures/index.js';
import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginViaCasUI,
  PERSONAS,
  parseXlsxBuffer,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 4 — S03: Mid-Plenary Delegate Swap & Live Ticket Reassignment', () => {
  test('S03: Scrutineer reassigns seat live, new holder votes on mobile, old holder blocked, audit .xlsx verified @m2 @a11y @zero-3p @invariant @excel', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('s03');
    const scrutClient = await clientAs('scrutineer');

    const session = await createVotingSession(adminClient, {
      name: `LiveSwap ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
      scrutineers: [PERSONAS.scrutineer.id],
    });
    await scrutClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
      ballots: [{ text: `SwapMotion ${runId}`, majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
    });
    await scrutClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
      voters: [
        {
          voterIdentifier: `UT-${runId}`,
          label: `ESN Utrecht ${runId}`,
          weight: 1,
          holderUserId: PERSONAS.delegateNL.id,
        },
      ],
    });
    await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
      endsAt: futureIso(20),
      timezone: 'Europe/Brussels',
      sendOpenEmail: false,
    });

    const d = await scrutClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
    const ticketId = d.body.tickets?.[0]?.id ?? '';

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

    const deCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const dePage = await deCtx.newPage();
    const deGuard = attachZeroThirdPartyGuard(dePage);

    try {
      await loginViaCasUI(nlPage, PERSONAS.delegateNL.id);
      await nlPage.goto(`${e2eEnv.baseUrl}/voting/${session.id}`);
      await expect(nlPage.getByText(`ESN Utrecht ${runId}`)).toBeVisible();

      await loginViaCasUI(scrutPage, PERSONAS.scrutineer.id);
      await scrutPage.goto(`${e2eEnv.baseUrl}/voting/${session.id}/manage`);
      await assertWcagAA(scrutPage, 'S03 Scrutineer Cockpit');

      expect(
        (
          await scrutClient.post(
            `/api/v1/voting-sessions/${session.id}/tickets/${ticketId}/reassign`,
            {
              newHolderUserId: PERSONAS.restrictedUser.id,
              reason: `Delegate left hall ${runId}`,
            },
          )
        ).status,
      ).toBe(200);

      await loginViaCasUI(dePage, PERSONAS.restrictedUser.id);
      await dePage.goto(`${e2eEnv.baseUrl}/voting/${session.id}`);
      await dePage.getByRole('radio', { name: 'Yes' }).click();
      await dePage.getByRole('button', { name: /submit/i }).click();
      await dePage
        .getByRole('dialog')
        .getByRole('button', { name: /confirm|submit/i })
        .click();
      await expect(dePage.getByText(/your vote was recorded/i)).toBeVisible();

      // Stale NL tab cannot submit
      const nlClient = await clientAs('delegateNL');
      const stale = await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId,
        idempotencyKey: `stale-${runId}`,
        choices: [
          { ballotId: d.body.ballots?.[0]?.id, optionId: d.body.ballots?.[0]?.options[0]?.id },
        ],
      });
      expect(stale.status).toBe(403);

      await scrutClient.post(`/api/v1/voting-sessions/${session.id}/stop`);
      const aud = await scrutClient.downloadBinary(
        `/api/v1/voting-sessions/${session.id}/voters/export`,
      );
      expect(aud.status).toBe(200);
      const wb = await parseXlsxBuffer(aud.buffer);
      expect(JSON.stringify(wb.sheets)).toContain(`Delegate left hall ${runId}`);

      scrutGuard.assertNoThirdPartyRequests();
      nlGuard.assertNoThirdPartyRequests();
      deGuard.assertNoThirdPartyRequests();
    } finally {
      scrutGuard.detach();
      nlGuard.detach();
      deGuard.detach();
      await scrutCtx.close();
      await nlCtx.close();
      await deCtx.close();
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
