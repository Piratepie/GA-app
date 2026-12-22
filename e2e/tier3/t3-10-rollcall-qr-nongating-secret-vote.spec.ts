import type { VotingSessionDto } from '../fixtures/index.js';
import {
  createVotingSession,
  expect,
  futureIso,
  PERSONAS,
  SseClient,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 3 — T3-10: Roll Call Rotating-QR Non-Gating × Active FORM_SECRET Vote', () => {
  test('T3-10: Checked-in delegate streams SSE, invalid QR fails, and absent delegate still votes in FORM_SECRET @m2 @sse', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('t310');
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');

    const rc = await createVotingSession(adminClient, {
      name: `T310RC ${runId}`,
      type: 'ROLL_CALL',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
      scrutineers: [PERSONAS.scrutineer.id],
    });
    const vote = await createVotingSession(adminClient, {
      name: `T310Vote ${runId}`,
      type: 'FORM_SECRET',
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
    await scrutClient.put(`/api/v1/voting-sessions/${vote.id}/ballots`, {
      ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
    });
    await scrutClient.post(`/api/v1/voting-sessions/${vote.id}/voters`, {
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
    await scrutClient.post(`/api/v1/voting-sessions/${vote.id}/start`, {
      endsAt: futureIso(20),
      timezone: 'Europe/Brussels',
      sendOpenEmail: false,
    });

    const sse = await SseClient.open(
      `/api/v1/sse/voting-sessions/${rc.id}`,
      await scrutClient.extractCookieHeader(),
    );
    try {
      await sse.waitForEvent((f) => f.event === 'connected', 5_000);
      const qr = await scrutClient.get<{ token: string }>(
        `/api/v1/voting-sessions/${rc.id}/roll-call/qr-token`,
      );
      expect(qr.status).toBe(200);

      await sse.measureLatency(
        async () => {
          expect(
            (
              await nlClient.post(`/api/v1/voting-sessions/${rc.id}/roll-call/check-in`, {
                token: qr.body.token,
              })
            ).status,
          ).toBe(200);
        },
        (f) => f.rawData.includes(PERSONAS.delegateNL.id) || f.rawData.includes('present'),
        1_000,
      );

      expect([400, 401]).toContain(
        (
          await nlClient.post(`/api/v1/voting-sessions/${rc.id}/roll-call/check-in`, {
            token: 'invalid-hmac-token',
          })
        ).status,
      );

      // delegateIT never checked in to rc, yet votes cleanly in vote session
      const d = await scrutClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${vote.id}`);
      const itSeat = d.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateIT.id);
      const voteRes = await itClient.post<{ recorded: boolean }>(
        `/api/v1/voting-sessions/${vote.id}/vote`,
        {
          ticketId: itSeat?.id,
          idempotencyKey: `t310-${runId}`,
          choices: [
            { ballotId: d.body.ballots?.[0]?.id, optionId: d.body.ballots?.[0]?.options[0]?.id },
          ],
        },
      );
      expect(voteRes.status).toBe(200);
      expect(voteRes.body.recorded).toBe(true);
    } finally {
      sse.close();
      await adminClient.delete(`/api/v1/voting-sessions/${rc.id}`);
      await adminClient.delete(`/api/v1/voting-sessions/${vote.id}`);
    }
  });
});
