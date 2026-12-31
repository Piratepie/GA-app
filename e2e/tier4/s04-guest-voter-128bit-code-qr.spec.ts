import type { VotingSessionDto } from '../fixtures/index.js';
import {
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
} from '../fixtures/index.js';

test.describe('Tier 4 — S04: External Guest Voter 128-Bit One-Time Code & QR Flow', () => {
  test('S04: Scrutineer generates 128-bit code + email, incognito guest votes on mobile, reload shows already voted @m2 @a11y @zero-3p @mailpit', async ({
    adminClient,
    browser,
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('s04');
    const scrutClient = await clientAs('scrutineer');

    const session = await createVotingSession(adminClient, {
      name: `GuestPlenary ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
      scrutineers: [PERSONAS.scrutineer.id],
    });
    await scrutClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
      ballots: [
        { text: `Partner Motion ${runId}`, majorityType: 'SIMPLE', options: ['Support', 'Oppose'] },
      ],
    });
    await scrutClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
      voters: [
        { voterIdentifier: `G-${runId}`, label: `Partner Org ${runId}`, weight: 1, isGuest: true },
      ],
    });
    await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
      endsAt: futureIso(20),
      timezone: 'Europe/Brussels',
      sendOpenEmail: false,
    });

    const d = await scrutClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
    const guestTicketId = d.body.tickets?.[0]?.id ?? '';
    const guestEmail = `guest.partner.${runId}@esn.test`;
    const sentAt = new Date();
    const gen = await scrutClient.post<{ code: string }>(
      `/api/v1/voting-sessions/${session.id}/tickets/${guestTicketId}/guest-code`,
      { sendEmail: true, email: guestEmail },
    );
    expect([200, 201]).toContain(gen.status);
    await mailpit.waitForEmail({ to: guestEmail, receivedAfter: sentAt });

    const scrutCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const scrutPage = await scrutCtx.newPage();
    const scrutGuard = attachZeroThirdPartyGuard(scrutPage);

    const guestCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const guestPage = await guestCtx.newPage();
    const guestGuard = attachZeroThirdPartyGuard(guestPage, { allowFakeCas: false });

    try {
      await loginAs(scrutPage, PERSONAS.scrutineer.id);
      await scrutPage.goto(`${e2eEnv.baseUrl}/voting/${session.id}/manage`);

      await guestPage.goto(
        `${e2eEnv.baseUrl}/vote/${session.id}?code=${encodeURIComponent(gen.body.code)}`,
      );
      await expect(guestPage.getByRole('group', { name: `Partner Motion ${runId}` })).toBeVisible();
      await assertWcagAA(guestPage, 'S04 Guest Voting Mobile');
      expect(
        await guestPage.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
      ).toBe(true);

      await guestPage.getByRole('radio', { name: 'Support' }).click();
      await guestPage.getByRole('button', { name: /submit/i }).click();
      await guestPage
        .getByRole('dialog')
        .getByRole('button', { name: /confirm|submit/i })
        .click();
      await expect(guestPage.getByText(/your vote was recorded/i)).toBeVisible();

      await guestPage.reload();
      await expect(guestPage.getByText(/already voted/i)).toBeVisible();

      scrutGuard.assertNoThirdPartyRequests();
      guestGuard.assertNoThirdPartyRequests();
    } finally {
      scrutGuard.detach();
      guestGuard.detach();
      await scrutCtx.close();
      await guestCtx.close();
      await deleteVotingSession(adminClient, session.id);
    }
  });
});
