import type { VotingSessionDto } from '../fixtures/index.js';
import {
  createVotingSession,
  expect,
  futureIso,
  PERSONAS,
  parseXlsxBuffer,
  SseClient,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

async function setupActiveSession(
  adminClient: Parameters<typeof createVotingSession>[0],
  runId: string,
) {
  const session = await createVotingSession(adminClient, {
    name: `Reassign ${runId}`,
    type: 'FORM_SECRET',
    isWeighted: false,
    publishedSince: new Date().toISOString(),
    scrutineers: [PERSONAS.scrutineer.id],
  });
  expect(
    (
      await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [{ text: `Q ${runId}`, majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          {
            voterIdentifier: `T1-${runId}`,
            label: `Seat 1 ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateNL.id,
          },
          {
            voterIdentifier: `T2-${runId}`,
            label: `Seat 2 ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateIT.id,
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
    t1Id: detail.body.tickets?.find((t) => t.voterIdentifier === `T1-${runId}`)?.id ?? '',
    t2Id: detail.body.tickets?.find((t) => t.voterIdentifier === `T2-${runId}`)?.id ?? '',
  };
}

test.describe('Tier 1 — F17: Live Ticket Reassignment & Audit Trail', () => {
  test('T1-F17-01: Scrutineer reassigns unused seat mid-session and new holder votes immediately @m2 @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('reas1');
    const scrutClient = await clientAs('scrutineer');
    const itClient = await clientAs('delegateIT');
    const { session, ballotId, yesOptionId, t1Id } = await setupActiveSession(adminClient, runId);

    try {
      const res = await scrutClient.post(
        `/api/v1/voting-sessions/${session.id}/tickets/${t1Id}/reassign`,
        {
          newHolderUserId: PERSONAS.delegateIT.id,
          reason: 'Delegate fell ill — proxy transfer',
        },
      );
      expect(res.status).toBe(200);

      const voteRes = await itClient.post<{ recorded: boolean; votedAt: string }>(
        `/api/v1/voting-sessions/${session.id}/vote`,
        {
          ticketId: t1Id,
          idempotencyKey: `reas-vote-${runId}`,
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

  test('T1-F17-02: Immutable ticket_holder_changes audit trail records chained reassignments A -> B -> C @m2 @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('reas2');
    const scrutClient = await clientAs('scrutineer');
    const { session, t1Id } = await setupActiveSession(adminClient, runId);

    try {
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/tickets/${t1Id}/reassign`, {
            newHolderUserId: PERSONAS.delegateIT.id,
            reason: 'Swap 1',
          })
        ).status,
      ).toBe(200);

      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/tickets/${t1Id}/reassign`, {
            newHolderUserId: PERSONAS.restrictedUser.id,
            reason: 'Swap 2',
          })
        ).status,
      ).toBe(200);

      const hist = await scrutClient.get<{
        changes: Array<{
          previousHolderUserId: string;
          newHolderUserId: string;
          changedByUserId: string;
          reason: string;
          changedAt: string;
        }>;
      }>(`/api/v1/voting-sessions/${session.id}/tickets/${t1Id}/history`);
      expect(hist.status).toBe(200);
      expect(hist.body.changes).toHaveLength(2);
      expect(hist.body.changes[0]?.previousHolderUserId).toBe(PERSONAS.delegateNL.id);
      expect(hist.body.changes[0]?.newHolderUserId).toBe(PERSONAS.delegateIT.id);
      expect(hist.body.changes[0]?.changedByUserId).toBe(PERSONAS.scrutineer.id);
      expect(hist.body.changes[1]?.previousHolderUserId).toBe(PERSONAS.delegateIT.id);
      expect(hist.body.changes[1]?.newHolderUserId).toBe(PERSONAS.restrictedUser.id);
      expect(hist.body.changes[1]?.changedByUserId).toBe(PERSONAS.admin.id);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F17-03: New holder receives real-time SSE notification on /api/v1/sse/user upon reassignment @m2 @sse', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('reas3');
    const scrutClient = await clientAs('scrutineer');
    const targetClient = await clientAs('restrictedUser');
    const { session, t1Id } = await setupActiveSession(adminClient, runId);

    const sse = await SseClient.open('/api/v1/sse/user', await targetClient.extractCookieHeader());
    try {
      expect(sse.status).toBe(200);
      await sse.waitForEvent((f) => f.event === 'connected', 5_000);

      const { frame } = await sse.measureLatency(
        async () => {
          const r = await scrutClient.post(
            `/api/v1/voting-sessions/${session.id}/tickets/${t1Id}/reassign`,
            { newHolderUserId: PERSONAS.restrictedUser.id, reason: 'Live SSE transfer' },
          );
          expect(r.status).toBe(200);
        },
        (f) => f.rawData.includes(session.id),
        2_000,
      );
      expect(frame.rawData).toContain(session.id);
    } finally {
      sse.close();
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F17-04: Reassignment grants a second proxy seat to a user who already holds another seat @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('reas4');
    const scrutClient = await clientAs('scrutineer');
    const itClient = await clientAs('delegateIT');
    const { session, ballotId, yesOptionId, t1Id, t2Id } = await setupActiveSession(
      adminClient,
      runId,
    );

    try {
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/tickets/${t1Id}/reassign`, {
            newHolderUserId: PERSONAS.delegateIT.id,
            reason: 'Proxy assignment',
          })
        ).status,
      ).toBe(200);

      expect(
        (
          await itClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: t1Id,
            idempotencyKey: `p1-${runId}`,
            choices: [{ ballotId, optionId: yesOptionId }],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await itClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: t2Id,
            idempotencyKey: `p2-${runId}`,
            choices: [{ ballotId, optionId: yesOptionId }],
          })
        ).status,
      ).toBe(200);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F17-05: Reassignment history is exported in Voters Audit .xlsx after session ends @m2 @excel', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('reas5');
    const scrutClient = await clientAs('scrutineer');
    const itClient = await clientAs('delegateIT');
    const { session, ballotId, yesOptionId, t1Id } = await setupActiveSession(adminClient, runId);

    try {
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/tickets/${t1Id}/reassign`, {
            newHolderUserId: PERSONAS.delegateIT.id,
            reason: `AuditReason ${runId}`,
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await itClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: t1Id,
            idempotencyKey: `aud-${runId}`,
            choices: [{ ballotId, optionId: yesOptionId }],
          })
        ).status,
      ).toBe(200);
      expect((await scrutClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );

      const dl = await scrutClient.downloadBinary(
        `/api/v1/voting-sessions/${session.id}/voters/export`,
      );
      expect(dl.status).toBe(200);
      const wb = await parseXlsxBuffer(dl.buffer);
      const allText = JSON.stringify(wb.sheets);
      expect(allText).toContain(PERSONAS.delegateIT.id);
      expect(allText).toContain(`AuditReason ${runId}`);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
