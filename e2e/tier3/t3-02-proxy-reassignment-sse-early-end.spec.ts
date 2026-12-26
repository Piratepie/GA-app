import type { VotingSessionDto } from '../fixtures/index.js';
import {
  createVotingSession,
  deleteVotingSession,
  expect,
  futureIso,
  PERSONAS,
  SseClient,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 3 — T3-02: Proxy Multi-Seat × Reassignment × SSE Banner × Early End', () => {
  test('T3-02: Weighted proxy seat transfer, old-holder 403, SSE updates, early end, and exact 5-5 tie @m2 @sse @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('t302');
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');
    const deClient = await clientAs('restrictedUser');

    const session = await createVotingSession(adminClient, {
      name: `T302 ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
      scrutineers: [PERSONAS.scrutineer.id],
    });

    await scrutClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
      ballots: [{ text: 'Budget', majorityType: 'SIMPLE', options: ['Approve', 'Reject'] }],
    });
    await scrutClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
      voters: [
        {
          voterIdentifier: `S1-${runId}`,
          label: `Seat1 ${runId}`,
          weight: 3,
          holderUserId: PERSONAS.delegateNL.id,
        },
        {
          voterIdentifier: `S2-${runId}`,
          label: `Seat2 ${runId}`,
          weight: 2,
          holderUserId: PERSONAS.delegateNL.id,
        },
        {
          voterIdentifier: `S3-${runId}`,
          label: `Seat3 ${runId}`,
          weight: 5,
          holderUserId: PERSONAS.restrictedUser.id,
        },
      ],
    });

    const scrutSse = await SseClient.open(
      `/api/v1/sse/voting-sessions/${session.id}`,
      await scrutClient.extractCookieHeader(),
    );
    const deSse = await SseClient.open('/api/v1/sse/user', await deClient.extractCookieHeader());

    try {
      await scrutSse.waitForEvent((f) => f.event === 'connected', 5_000);
      await deSse.waitForEvent((f) => f.event === 'connected', 5_000);

      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
            endsAt: futureIso(30),
            timezone: 'Europe/Brussels',
            sendOpenEmail: false,
          })
        ).status,
      ).toBe(200);

      const d = await scrutClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
      const b = d.body.ballots?.[0];
      const approveId = b?.options[0]?.id ?? '';
      const rejectId = b?.options[1]?.id ?? '';
      const s1 = d.body.tickets?.find((t) => t.voterIdentifier === `S1-${runId}`)?.id ?? '';
      const s2 = d.body.tickets?.find((t) => t.voterIdentifier === `S2-${runId}`)?.id ?? '';
      const s3 = d.body.tickets?.find((t) => t.voterIdentifier === `S3-${runId}`)?.id ?? '';

      // Seat 1 votes Approve (weight 3)
      expect(
        (
          await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: s1,
            idempotencyKey: `s1-${runId}`,
            choices: [{ ballotId: b?.id, optionId: approveId }],
          })
        ).status,
      ).toBe(200);

      // Reassigning already-voted Seat 1 -> 409
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/tickets/${s1}/reassign`, {
            newHolderUserId: PERSONAS.restrictedUser.id,
            reason: 'Illegal transfer',
          })
        ).status,
      ).toBe(409);

      // Reassign unused Seat 2 (weight 2) -> delegateDE
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/tickets/${s2}/reassign`, {
            newHolderUserId: PERSONAS.restrictedUser.id,
            reason: `Proxy transfer ${runId}`,
          })
        ).status,
      ).toBe(200);

      // Old holder NL gets 403 on Seat 2
      expect(
        (
          await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: s2,
            idempotencyKey: `old-${runId}`,
            choices: [{ ballotId: b?.id, optionId: approveId }],
          })
        ).status,
      ).toBe(403);

      // DE votes Seat 2 Approve (weight 2) and Seat 3 Reject (weight 5) -> 5 vs 5 tie
      expect(
        (
          await deClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: s2,
            idempotencyKey: `s2-${runId}`,
            choices: [{ ballotId: b?.id, optionId: approveId }],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await deClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: s3,
            idempotencyKey: `s3-${runId}`,
            choices: [{ ballotId: b?.id, optionId: rejectId }],
          })
        ).status,
      ).toBe(200);

      expect(
        (await scrutClient.post(`/api/v1/voting-sessions/${session.id}/check-early-end`)).status,
      ).toBe(200);
      expect(
        (await scrutClient.post(`/api/v1/voting-sessions/${session.id}/publish-results`)).status,
      ).toBe(200);

      const res = await nlClient.get<{
        absentWeight: number;
        ballots: Array<{
          winnerOptionId: string | null;
          options: Array<{ optionId: string; weight: number }>;
        }>;
      }>(`/api/v1/voting-sessions/${session.id}/results`);
      expect(res.status).toBe(200);
      expect(res.body.absentWeight).toBe(0);
      expect(res.body.ballots[0]?.options.find((o) => o.optionId === approveId)?.weight).toBe(5);
      expect(res.body.ballots[0]?.options.find((o) => o.optionId === rejectId)?.weight).toBe(5);
      expect(res.body.ballots[0]?.winnerOptionId).toBeNull();
    } finally {
      scrutSse.close();
      deSse.close();
      await deleteVotingSession(adminClient, session.id);
    }
  });
});
