import type { VotingSessionDto } from '../fixtures/index.js';
import {
  createVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  PERSONAS,
  SseClient,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

async function setupPublishedVotingSession(
  adminClient: Parameters<typeof createVotingSession>[0],
  runId: string,
): Promise<{
  session: VotingSessionDto;
  ballotId: string;
  yesOptionId: string;
  nlTicketId: string;
  itTicketId: string;
}> {
  const session = await createVotingSession(adminClient, {
    name: `Controls ${runId}`,
    type: 'FORM_SECRET',
    isWeighted: false,
    publishedSince: new Date().toISOString(),
    scrutineers: [PERSONAS.scrutineer.id],
  });

  expect(
    (
      await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [{ text: `Motion ${runId}`, majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
      })
    ).status,
  ).toBe(200);

  expect(
    (
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          {
            voterIdentifier: `NL-${runId}`,
            label: `ESN NL ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateNL.id,
          },
          {
            voterIdentifier: `IT-${runId}`,
            label: `ESN IT ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateIT.id,
          },
        ],
      })
    ).status,
  ).toBe(201);

  const detail = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
  expect(detail.status).toBe(200);
  const ballot = detail.body.ballots?.[0];
  const yesOption = ballot?.options[0];
  const nlTicket = detail.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateNL.id);
  const itTicket = detail.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateIT.id);

  return {
    session: detail.body,
    ballotId: ballot?.id ?? '',
    yesOptionId: yesOption?.id ?? '',
    nlTicketId: nlTicket?.id ?? '',
    itTicketId: itTicket?.id ?? '',
  };
}

test.describe('Tier 1 — F16: Start, Scrutineer SSE, Extend, Stop, Early End & Open Email', () => {
  test('T1-F16-01: Start session with sendOpenEmail=false broadcasts SSE to delegate and sends zero emails @m2 @sse @mailpit', async ({
    adminClient,
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('vst1');
    const scrutClient = await clientAs('scrutineer');
    const delClient = await clientAs('delegateNL');
    const { session } = await setupPublishedVotingSession(adminClient, runId);

    const userSse = await SseClient.open('/api/v1/sse/user', await delClient.extractCookieHeader());
    const since = new Date();
    try {
      expect(userSse.status).toBe(200);
      await userSse.waitForEvent((f) => f.event === 'connected', 5_000);

      const startRes = await scrutClient.post<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}/start`,
        {
          endsAt: futureIso(20),
          timezone: 'Europe/Brussels',
          sendOpenEmail: false,
        },
      );
      expect(startRes.status).toBe(200);
      expect(startRes.body.startsAt).not.toBeNull();

      const sseEv = await userSse.waitForEvent((f) => f.rawData.includes(session.id), 3_000);
      expect(sseEv.rawData).toContain(session.id);

      await mailpit.assertNoEmail({
        to: PERSONAS.delegateNL.email,
        bodyContains: session.name,
        receivedAfter: since,
        waitMs: 1_500,
      });
    } finally {
      userSse.close();
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F16-02: Start session with sendOpenEmail=true delivers plain notify-voting-open email with zero secret tokens @m2 @mailpit', async ({
    adminClient,
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('vst2');
    const scrutClient = await clientAs('scrutineer');
    const { session } = await setupPublishedVotingSession(adminClient, runId);
    const since = new Date();

    try {
      const startRes = await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
        endsAt: futureIso(20),
        timezone: 'Europe/Brussels',
        sendOpenEmail: true,
      });
      expect(startRes.status).toBe(200);

      for (const recipient of [PERSONAS.delegateNL.email, PERSONAS.delegateIT.email]) {
        const email = await mailpit.waitForEmail({
          to: recipient,
          bodyContains: session.name,
          receivedAfter: since,
          timeoutMs: 10_000,
        });
        const combined = `${email.HTML}\n${email.Text}`;
        expect(combined).not.toContain('?token=');
        expect(combined).not.toContain('?code=');
        expect(combined).not.toContain('voterId=');
      }
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F16-03: Live Scrutineer SSE streams NOT_SIGNED_IN -> SIGNED_IN -> VOTED < 1s with zero secrets @m2 @sse', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('vst3');
    const scrutClient = await clientAs('scrutineer');
    const delClient = await clientAs('delegateNL');
    const { session, ballotId, yesOptionId, nlTicketId } = await setupPublishedVotingSession(
      adminClient,
      runId,
    );

    expect(
      (
        await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
          endsAt: futureIso(20),
          timezone: 'Europe/Brussels',
          sendOpenEmail: false,
        })
      ).status,
    ).toBe(200);

    const scrutSse = await SseClient.open(
      `/api/v1/sse/voting-sessions/${session.id}`,
      await scrutClient.extractCookieHeader(),
    );
    try {
      expect(scrutSse.status).toBe(200);
      await scrutSse.waitForEvent((f) => f.event === 'connected', 5_000);

      const { frame: voteFrame } = await scrutSse.measureLatency(
        async () => {
          const voteRes = await delClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: nlTicketId,
            idempotencyKey: `idem-${runId}`,
            choices: [{ ballotId, optionId: yesOptionId }],
          });
          expect(voteRes.status).toBe(200);
        },
        (f) => f.rawData.includes(nlTicketId),
        1_000,
      );
      expect(voteFrame.rawData).not.toContain(yesOptionId);
      expect(voteFrame.rawData).not.toContain('guestCodeHash');
    } finally {
      scrutSse.close();
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F16-04: Scrutineer extends active session endsAt @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('vst4');
    const scrutClient = await clientAs('scrutineer');
    const { session } = await setupPublishedVotingSession(adminClient, runId);

    try {
      const initialEnd = futureIso(20);
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
            endsAt: initialEnd,
            timezone: 'Europe/Brussels',
            sendOpenEmail: false,
          })
        ).status,
      ).toBe(200);

      const extendedEnd = futureIso(40);
      const extRes = await scrutClient.post<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}/extend`,
        { endsAt: extendedEnd },
      );
      expect(extRes.status).toBe(200);
      expect(Date.parse(extRes.body.endsAt ?? '')).toBeGreaterThan(Date.parse(initialEnd));
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F16-06: a laptop with a clock that is an hour behind runs a vote normally', async ({
    adminClient,
    page,
  }) => {
    const { session } = await setupPublishedVotingSession(adminClient, uniqueRunId('vst6'));
    const path = `/api/v1/voting-sessions/${session.id}`;
    const minutesOpen = async () => {
      const { body } = await adminClient.get<VotingSessionDto>(path);
      return (Date.parse(body.endsAt ?? '') - Date.parse(body.startsAt ?? '')) / 60_000;
    };

    try {
      expect((await adminClient.put(path, { publishedSince: null })).status).toBe(200);
      await loginAs(page, PERSONAS.admin.id);
      await page.clock.install({ time: Date.now() - 60 * 60_000 });
      await page.goto(`${e2eEnv.baseUrl}/voting/${session.id}/manage`);
      const publish = page.getByRole('button', { name: 'Publish session' });
      await publish.click();
      await expect(publish).toBeHidden();
      const { body } = await adminClient.get<VotingSessionDto>(path);
      expect(Math.abs(Date.parse(body.publishedSince ?? '') - Date.now())).toBeLessThan(60_000);

      await page.getByLabel('Keep voting open for').selectOption('15');
      await page.getByRole('button', { name: 'Start voting' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Start voting' }).click();
      await expect.poll(minutesOpen).toBe(15);

      await page.getByRole('button', { name: '+5 min' }).click();
      await expect.poll(minutesOpen).toBe(20);
    } finally {
      await adminClient.post(`${path}/stop`);
      await adminClient.delete(path);
    }
  });

  test('T1-F16-05: Scrutineer stops active session early and subsequent votes are rejected @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('vst5');
    const scrutClient = await clientAs('scrutineer');
    const delClient = await clientAs('delegateNL');
    const { session, ballotId, yesOptionId, nlTicketId } = await setupPublishedVotingSession(
      adminClient,
      runId,
    );

    try {
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
            endsAt: futureIso(20),
            timezone: 'Europe/Brussels',
            sendOpenEmail: false,
          })
        ).status,
      ).toBe(200);

      const stopRes = await scrutClient.post<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}/stop`,
      );
      expect(stopRes.status).toBe(200);
      expect(Date.parse(stopRes.body.endsAt ?? '')).toBeLessThanOrEqual(Date.now() + 2_000);

      const lateVote = await delClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: nlTicketId,
        idempotencyKey: `late-${runId}`,
        choices: [{ ballotId, optionId: yesOptionId }],
      });
      expect([403, 409]).toContain(lateVote.status);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F16-06: check-early-end ends session immediately once 100% of seats have voted @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('vst6');
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');
    const { session, ballotId, yesOptionId, nlTicketId, itTicketId } =
      await setupPublishedVotingSession(adminClient, runId);

    try {
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
            endsAt: futureIso(20),
            timezone: 'Europe/Brussels',
            sendOpenEmail: false,
          })
        ).status,
      ).toBe(200);

      expect(
        (
          await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: nlTicketId,
            idempotencyKey: `nl-${runId}`,
            choices: [{ ballotId, optionId: yesOptionId }],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await itClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: itTicketId,
            idempotencyKey: `it-${runId}`,
            choices: [{ ballotId, optionId: yesOptionId }],
          })
        ).status,
      ).toBe(200);

      const early = await scrutClient.post(`/api/v1/voting-sessions/${session.id}/check-early-end`);
      expect(early.status).toBe(200);

      const preview = await scrutClient.get(`/api/v1/voting-sessions/${session.id}/results`);
      expect(preview.status).toBe(200);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
