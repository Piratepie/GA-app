import type { VotingSessionDto } from '../fixtures/index.js';
import {
  assertCanonicalError,
  createVotingSession,
  expect,
  futureIso,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

async function setupActiveReassignSession(
  adminClient: Parameters<typeof createVotingSession>[0],
  runId: string,
) {
  const session = await createVotingSession(adminClient, {
    name: `ReasNeg ${runId}`,
    type: 'FORM_SECRET',
    isWeighted: false,
    publishedSince: new Date().toISOString(),
    scrutineers: [PERSONAS.scrutineer.id],
  });
  await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
    ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
  });
  await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
    voters: [
      {
        voterIdentifier: `T1-${runId}`,
        label: `T1 ${runId}`,
        weight: 1,
        holderUserId: PERSONAS.delegateNL.id,
      },
    ],
  });
  await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
    endsAt: futureIso(20),
    timezone: 'Europe/Brussels',
    sendOpenEmail: false,
  });
  const d = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
  const b = d.body.ballots?.[0];
  return {
    session: d.body,
    ballotId: b?.id ?? '',
    yesId: b?.options[0]?.id ?? '',
    ticketId: d.body.tickets?.[0]?.id ?? '',
  };
}

test.describe('Tier 2 — F17: Ticket Reassignment Security & Core Invariant #6', () => {
  test('T2-F17-01: Core Invariant #6 — Old holder immediately gets 403 attempting to vote after reassignment @m2 @security @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('rn1');
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');
    const { session, ballotId, yesId, ticketId } = await setupActiveReassignSession(
      adminClient,
      runId,
    );

    try {
      expect(
        (
          await scrutClient.post(
            `/api/v1/voting-sessions/${session.id}/tickets/${ticketId}/reassign`,
            { newHolderUserId: PERSONAS.delegateIT.id, reason: 'Handover' },
          )
        ).status,
      ).toBe(200);

      const staleVote = await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId,
        idempotencyKey: `stale-${runId}`,
        choices: [{ ballotId, optionId: yesId }],
      });
      expect(staleVote.status).toBe(403);
      assertCanonicalError(staleVote);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F17-02: Core Invariant #6 — Already-voted ticket CANNOT be reassigned (409) @m2 @security @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('rn2');
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');
    const { session, ballotId, yesId, ticketId } = await setupActiveReassignSession(
      adminClient,
      runId,
    );

    try {
      expect(
        (
          await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId,
            idempotencyKey: `used-${runId}`,
            choices: [{ ballotId, optionId: yesId }],
          })
        ).status,
      ).toBe(200);

      const reassignScrut = await scrutClient.post(
        `/api/v1/voting-sessions/${session.id}/tickets/${ticketId}/reassign`,
        { newHolderUserId: PERSONAS.delegateIT.id, reason: 'Too late' },
      );
      expect(reassignScrut.status).toBe(409);
      assertCanonicalError(reassignScrut);

      const reassignAdmin = await adminClient.post(
        `/api/v1/voting-sessions/${session.id}/tickets/${ticketId}/reassign`,
        { newHolderUserId: PERSONAS.delegateIT.id, reason: 'Admin too late' },
      );
      expect(reassignAdmin.status).toBe(409);
      assertCanonicalError(reassignAdmin);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F17-03: Permission matrix — holder, target, and unassigned scrutineer cannot reassign ticket (403) @m2 @security @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('rn3');
    const { session, ticketId } = await setupActiveReassignSession(adminClient, runId);

    try {
      for (const role of ['delegateNL', 'delegateIT', 'restrictedUser'] as const) {
        const client = await clientAs(role);
        const res = await client.post(
          `/api/v1/voting-sessions/${session.id}/tickets/${ticketId}/reassign`,
          { newHolderUserId: PERSONAS.delegateIT.id, reason: 'Unauthorized' },
        );
        expect(res.status).toBe(403);
        assertCanonicalError(res);
      }
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F17-04: Core Invariant #6 — Zero voting token exposure to scrutineers and scrutineer cannot cast delegate vote @m2 @security @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('rn4');
    const scrutClient = await clientAs('scrutineer');
    const { session, ballotId, yesId, ticketId } = await setupActiveReassignSession(
      adminClient,
      runId,
    );

    try {
      const votersRes = await scrutClient.get(`/api/v1/voting-sessions/${session.id}/voters`);
      expect(votersRes.status).toBe(200);
      expect(votersRes.rawText).not.toContain('guestCodeHash');
      expect(votersRes.rawText).not.toContain('"token"');

      const tokenRoute = await scrutClient.get(
        `/api/v1/voting-sessions/${session.id}/tickets/${ticketId}/token`,
      );
      expect(tokenRoute.status).toBe(404);

      const proxyCheat = await scrutClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId,
        idempotencyKey: `cheat-${runId}`,
        choices: [{ ballotId, optionId: yesId }],
      });
      expect(proxyCheat.status).toBe(403);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F17-05: Reassigning after session ends or with invalid/empty newHolderUserId is rejected @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('rn5');
    const scrutClient = await clientAs('scrutineer');
    const { session, ticketId } = await setupActiveReassignSession(adminClient, runId);

    try {
      const emptyUser = await scrutClient.post(
        `/api/v1/voting-sessions/${session.id}/tickets/${ticketId}/reassign`,
        { newHolderUserId: '', reason: 'Blank' },
      );
      expect([400, 404]).toContain(emptyUser.status);
      assertCanonicalError(emptyUser);

      const ghostUser = await scrutClient.post(
        `/api/v1/voting-sessions/${session.id}/tickets/${ticketId}/reassign`,
        { newHolderUserId: 'ghost_user_xyz', reason: 'Ghost' },
      );
      expect([400, 404]).toContain(ghostUser.status);
      assertCanonicalError(ghostUser);

      expect((await scrutClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      const afterEnd = await scrutClient.post(
        `/api/v1/voting-sessions/${session.id}/tickets/${ticketId}/reassign`,
        { newHolderUserId: PERSONAS.delegateIT.id, reason: 'Ended' },
      );
      expect([400, 409]).toContain(afterEnd.status);
      assertCanonicalError(afterEnd);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
