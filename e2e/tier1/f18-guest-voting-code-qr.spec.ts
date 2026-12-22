import type { VotingSessionDto } from '../fixtures/index.js';
import {
  createVotingSession,
  e2eEnv,
  expect,
  futureIso,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

async function setupGuestSession(
  adminClient: Parameters<typeof createVotingSession>[0],
  runId: string,
) {
  const session = await createVotingSession(adminClient, {
    name: `GuestVote ${runId}`,
    type: 'FORM_SECRET',
    isWeighted: false,
    publishedSince: new Date().toISOString(),
    scrutineers: [PERSONAS.scrutineer.id],
  });
  expect(
    (
      await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [
          { text: `Guest Motion ${runId}`, majorityType: 'SIMPLE', options: ['Yes', 'No'] },
        ],
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          {
            voterIdentifier: `GUEST-${runId}`,
            label: `External Guest ${runId}`,
            weight: 1,
            isGuest: true,
            holderUserId: null,
            holderEmail: null,
          },
        ],
      })
    ).status,
  ).toBe(201);
  expect(
    (
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
        endsAt: futureIso(25),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      })
    ).status,
  ).toBe(200);

  const detail = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
  const ballot = detail.body.ballots?.[0];
  return {
    session: detail.body,
    ballotId: ballot?.id ?? '',
    yesOptionId: ballot?.options[0]?.id ?? '',
    guestTicketId: detail.body.tickets?.[0]?.id ?? '',
  };
}

test.describe('Tier 1 — F18: Guest One-Time 128-bit Code / QR Fallback', () => {
  test('T1-F18-01: Scrutineer generates one-time 128-bit CSPRNG guest code shown once only (Bug #3) @m2 @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('gst1');
    const scrutClient = await clientAs('scrutineer');
    const { session, guestTicketId } = await setupGuestSession(adminClient, runId);

    try {
      const genRes = await scrutClient.post<{ code: string; voteUrl: string }>(
        `/api/v1/voting-sessions/${session.id}/tickets/${guestTicketId}/guest-code`,
        { sendEmail: false },
      );
      expect([200, 201]).toContain(genRes.status);
      expect(genRes.body.code.length).toBeGreaterThanOrEqual(22);
      expect(genRes.body.voteUrl).toContain(`/vote/${session.id}`);
      expect(genRes.body.voteUrl).toContain(genRes.body.code);

      const statusRes = await scrutClient.get(`/api/v1/voting-sessions/${session.id}/voters`);
      expect(statusRes.status).toBe(200);
      expect(statusRes.rawText).not.toContain(genRes.body.code);
      expect(statusRes.rawText).not.toContain('guestCodeHash');
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F18-02: Unauthenticated guest loads ballot and submits vote via 128-bit code @m2', async ({
    adminClient,
    anonClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('gst2');
    const scrutClient = await clientAs('scrutineer');
    const { session, ballotId, yesOptionId, guestTicketId } = await setupGuestSession(
      adminClient,
      runId,
    );

    try {
      const genRes = await scrutClient.post<{ code: string }>(
        `/api/v1/voting-sessions/${session.id}/tickets/${guestTicketId}/guest-code`,
        { sendEmail: false },
      );
      expect([200, 201]).toContain(genRes.status);
      const code = genRes.body.code;

      const loadRes = await anonClient.get<{ ballots: unknown[]; seatLabel?: string }>(
        `/api/v1/vote/guest/${session.id}?code=${encodeURIComponent(code)}`,
      );
      expect(loadRes.status).toBe(200);
      expect(Array.isArray(loadRes.body.ballots)).toBe(true);

      const voteRes = await anonClient.post<{ recorded: boolean; votedAt: string }>(
        `/api/v1/vote/guest/${session.id}`,
        {
          code,
          idempotencyKey: `gvote-${runId}`,
          choices: [{ ballotId, optionId: yesOptionId }],
        },
      );
      expect(voteRes.status).toBe(200);
      expect(voteRes.body.recorded).toBe(true);
      expect(voteRes.body.votedAt).toBeTruthy();
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F18-03: Guest voting UI (/vote/:sessionId?code=...) completes mobile ballot submission unauthenticated @m2 @ui', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('gst3');
    const scrutClient = await clientAs('scrutineer');
    const { session, guestTicketId } = await setupGuestSession(adminClient, runId);

    const genRes = await scrutClient.post<{ code: string }>(
      `/api/v1/voting-sessions/${session.id}/tickets/${guestTicketId}/guest-code`,
      { sendEmail: false },
    );
    expect([200, 201]).toContain(genRes.status);

    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    try {
      await page.goto(
        `${e2eEnv.baseUrl}/vote/${session.id}?code=${encodeURIComponent(genRes.body.code)}`,
      );
      expect(page.url()).not.toContain('/auth');
      await expect(page.getByText(`Guest Motion ${runId}`)).toBeVisible();
      await page.getByRole('radio', { name: 'Yes' }).click();
      await page.getByRole('button', { name: /submit/i }).click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: /confirm|submit/i })
        .click();
      await expect(page.getByText(/your vote was recorded/i)).toBeVisible();
    } finally {
      await context.close();
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F18-04: Regenerating a guest code invalidates previous code and enables new code @m2', async ({
    adminClient,
    anonClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('gst4');
    const scrutClient = await clientAs('scrutineer');
    const { session, ballotId, yesOptionId, guestTicketId } = await setupGuestSession(
      adminClient,
      runId,
    );

    try {
      const gen1 = await scrutClient.post<{ code: string }>(
        `/api/v1/voting-sessions/${session.id}/tickets/${guestTicketId}/guest-code`,
        { sendEmail: false },
      );
      expect([200, 201]).toContain(gen1.status);

      const gen2 = await scrutClient.post<{ code: string }>(
        `/api/v1/voting-sessions/${session.id}/tickets/${guestTicketId}/guest-code`,
        { sendEmail: false },
      );
      expect([200, 201]).toContain(gen2.status);
      expect(gen2.body.code).not.toBe(gen1.body.code);

      const oldAttempt = await anonClient.get(
        `/api/v1/vote/guest/${session.id}?code=${encodeURIComponent(gen1.body.code)}`,
      );
      expect([401, 404]).toContain(oldAttempt.status);

      const newVote = await anonClient.post(`/api/v1/vote/guest/${session.id}`, {
        code: gen2.body.code,
        idempotencyKey: `regen-${runId}`,
        choices: [{ ballotId, optionId: yesOptionId }],
      });
      expect(newVote.status).toBe(200);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F18-05: Guest code email delivery sends notify-guest-voting-code via Mailpit @m2 @mailpit', async ({
    adminClient,
    anonClient,
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('gst5');
    const scrutClient = await clientAs('scrutineer');
    const { session, ballotId, yesOptionId, guestTicketId } = await setupGuestSession(
      adminClient,
      runId,
    );
    const guestEmail = `guest.${runId}@external.test`;
    const since = new Date();

    try {
      const genRes = await scrutClient.post<{ code: string }>(
        `/api/v1/voting-sessions/${session.id}/tickets/${guestTicketId}/guest-code`,
        { sendEmail: true, email: guestEmail },
      );
      expect([200, 201]).toContain(genRes.status);

      const mail = await mailpit.waitForEmail({
        to: guestEmail,
        receivedAfter: since,
        timeoutMs: 10_000,
      });
      const combined = `${mail.HTML}\n${mail.Text}`;
      expect(combined).toContain(`/vote/${session.id}?code=${genRes.body.code}`);

      const voteRes = await anonClient.post(`/api/v1/vote/guest/${session.id}`, {
        code: genRes.body.code,
        idempotencyKey: `mail-gvote-${runId}`,
        choices: [{ ballotId, optionId: yesOptionId }],
      });
      expect(voteRes.status).toBe(200);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
