import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  buildVoterRollXlsx,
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

test.describe('Tier 4 — S02: Plenary Weighted Secret Vote on Mobile Phones', () => {
  test('S02: Multi-persona weighted FORM_SECRET vote across scrutineer desktop and delegate mobile viewports @m2 @a11y @zero-3p @invariant @mailpit @excel', async ({
    adminClient,
    browser,
    clientAs,
    dbSecrecy,
    mailpit,
  }) => {
    const runId = uniqueRunId('s02');
    const scrutClient = await clientAs('scrutineer');

    const session = await createVotingSession(adminClient, {
      name: `Plenary Secret ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
      scrutineers: [PERSONAS.scrutineer.id],
    });

    await scrutClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
      ballots: [
        {
          text: `Budget Approval ${runId}`,
          majorityType: 'SIMPLE',
          options: ['Approve', 'Reject'],
        },
        { text: `Statute Amendment ${runId}`, majorityType: 'TWO_THIRDS', options: ['Yes', 'No'] },
      ],
    });
    const xlsxBuf = await buildVoterRollXlsx([
      {
        voterIdentifier: `NL-${runId}`,
        label: `ESN NL ${runId}`,
        weight: 4,
        holderUserId: PERSONAS.delegateNL.id,
      },
      {
        voterIdentifier: `BE-${runId}`,
        label: `Proxy BE ${runId}`,
        weight: 2,
        holderUserId: PERSONAS.delegateNL.id,
      },
      {
        voterIdentifier: `IT-${runId}`,
        label: `ESN IT ${runId}`,
        weight: 3,
        holderUserId: PERSONAS.delegateIT.id,
      },
    ]);
    expect(
      (
        await scrutClient.uploadMultipart(`/api/v1/voting-sessions/${session.id}/voters/import`, {
          file: {
            name: 'roll.xlsx',
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            buffer: xlsxBuf,
          },
        })
      ).status,
    ).toBe(201);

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

    const itCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const itPage = await itCtx.newPage();
    const itGuard = attachZeroThirdPartyGuard(itPage);

    try {
      await loginViaCasUI(scrutPage, PERSONAS.scrutineer.id);
      await scrutPage.goto(`${e2eEnv.baseUrl}/voting/${session.id}/manage`);
      await assertWcagAA(scrutPage, 'S02 Manage Voting Session');

      const startedAt = new Date();
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
            endsAt: futureIso(20),
            timezone: 'Europe/Brussels',
            sendOpenEmail: true,
          })
        ).status,
      ).toBe(200);

      const openMail = await mailpit.waitForEmail({
        to: PERSONAS.delegateNL.email,
        bodyContains: session.name,
        receivedAfter: startedAt,
      });
      expect(openMail.HTML).not.toContain('?code=');
      expect(openMail.HTML).not.toContain('?token=');

      // Delegate NL casts both seats on Mobile 390x844
      await loginViaCasUI(nlPage, PERSONAS.delegateNL.id);
      await nlPage.goto(`${e2eEnv.baseUrl}/voting/${session.id}`);
      await assertWcagAA(nlPage, 'S02 Delegate Ballot Mobile');
      expect(
        await nlPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      ).toBe(true);

      for (const seatLabel of [`ESN NL ${runId}`, `Proxy BE ${runId}`]) {
        await nlPage.getByText(seatLabel).first().click();
        await nlPage.getByRole('radio', { name: 'Approve' }).click();
        await nlPage.getByRole('radio', { name: 'Yes' }).click();
        await nlPage.getByRole('button', { name: /submit/i }).click();
        await nlPage
          .getByRole('dialog')
          .getByRole('button', { name: /confirm|submit/i })
          .click();
        await expect(nlPage.getByText(/your vote was recorded/i)).toBeVisible();
      }

      // Delegate IT votes on Mobile 390x844
      await loginViaCasUI(itPage, PERSONAS.delegateIT.id);
      await itPage.goto(`${e2eEnv.baseUrl}/voting/${session.id}`);
      await itPage.getByRole('radio', { name: 'Reject' }).click();
      await itPage.getByRole('radio', { name: 'No' }).click();
      await itPage.getByRole('button', { name: /submit/i }).click();
      await itPage
        .getByRole('dialog')
        .getByRole('button', { name: /confirm|submit/i })
        .click();
      await expect(itPage.getByText(/your vote was recorded/i)).toBeVisible();

      // Scrutineer stops & publishes results
      expect((await scrutClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      expect(
        (await scrutClient.post(`/api/v1/voting-sessions/${session.id}/publish-results`)).status,
      ).toBe(200);

      await scrutPage.goto(`${e2eEnv.baseUrl}/voting/${session.id}`);
      await assertWcagAA(scrutPage, 'S02 Voting Results');

      const resXlsx = await scrutClient.downloadBinary(
        `/api/v1/voting-sessions/${session.id}/results/export`,
      );
      expect(resXlsx.status).toBe(200);
      const wb = await parseXlsxBuffer(resXlsx.buffer);
      expect(JSON.stringify(wb.sheets)).toContain(`Budget Approval ${runId}`);

      await dbSecrecy.assertVotingResultsSecrecySchema();
      expect(await dbSecrecy.countPublicChoicesForSession(session.id)).toBe(0);

      scrutGuard.assertNoThirdPartyRequests();
      nlGuard.assertNoThirdPartyRequests();
      itGuard.assertNoThirdPartyRequests();
    } finally {
      scrutGuard.detach();
      nlGuard.detach();
      itGuard.detach();
      await scrutCtx.close();
      await nlCtx.close();
      await itCtx.close();
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
