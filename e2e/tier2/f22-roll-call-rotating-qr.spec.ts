import type { VotingSessionDto } from '../fixtures/index.js';
import {
  assertCanonicalError,
  createVotingSession,
  deleteVotingSession,
  expect,
  PERSONAS,
  readCheckInCode,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

async function setupRcNeg(adminClient: Parameters<typeof createVotingSession>[0], runId: string) {
  const session = await createVotingSession(adminClient, {
    name: `RCNeg ${runId}`,
    type: 'ROLL_CALL',
    isWeighted: false,
    publishedSince: new Date().toISOString(),
    scrutineers: [PERSONAS.scrutineer.id],
  });
  await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
    voters: [
      {
        voterIdentifier: `R1-${runId}`,
        label: `R1 ${runId}`,
        weight: 1,
        holderUserId: PERSONAS.delegateNL.id,
      },
      {
        voterIdentifier: `R2-${runId}`,
        label: `R2 ${runId}`,
        weight: 1,
        holderUserId: PERSONAS.delegateIT.id,
      },
    ],
  });
  const d = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
  return {
    session: d.body,
    t1: d.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateNL.id)?.id ?? '',
  };
}

test.describe('Tier 2 — F22: ROLL_CALL Rotating-QR Security & Edge Cases', () => {
  test('T2-F22-01: A picture of the screen is not enough, and the number after it is @m2 @security', async ({
    adminClient,
    clientAs,
  }) => {
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');
    const { session } = await setupRcNeg(adminClient, uniqueRunId('rcrot'));
    const path = `/api/v1/voting-sessions/${session.id}/roll-call`;

    try {
      const picture = await scrutClient.get<{ token: string; number: string }>(`${path}/qr-token`);
      expect(picture.status).toBe(200);
      const refused = await nlClient.post(`${path}/check-in`, {
        token: picture.body.token,
        number: picture.body.number,
      });
      expect(refused.status).toBe(400);
      assertCanonicalError(refused);

      const code = await readCheckInCode(scrutClient, session.id);
      expect((await nlClient.post(`${path}/check-in`, code)).status).toBe(200);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T2-F22-02: Forged, tampered, and cross-session Roll Call QR tokens are rejected with 400/401 @m2 @security', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('rcforg');
    const scrutClient = await clientAs('scrutineer');
    const itClient = await clientAs('delegateIT');
    const rc1 = await setupRcNeg(adminClient, `${runId}a`);
    const rc2 = await setupRcNeg(adminClient, `${runId}b`);

    try {
      const qr2 = await readCheckInCode(scrutClient, rc2.session.id);

      for (const badToken of ['forged-hmac-token-000', 'tampered.0.deadbeef', qr2.token]) {
        const res = await itClient.post(
          `/api/v1/voting-sessions/${rc1.session.id}/roll-call/check-in`,
          { token: badToken, number: '1234' },
        );
        expect([400, 401]).toContain(res.status);
        assertCanonicalError(res);
      }
    } finally {
      await deleteVotingSession(adminClient, rc1.session.id);
      await deleteVotingSession(adminClient, rc2.session.id);
    }
  });

  test('T2-F22-03: Non-seat-holder scanning a valid Roll Call QR is rejected with 403 @m2 @security', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('rcnoseat');
    const scrutClient = await clientAs('scrutineer');
    const deClient = await clientAs('restrictedUser');
    const { session } = await setupRcNeg(adminClient, runId);

    try {
      const code = await readCheckInCode(scrutClient, session.id);

      const res = await deClient.post(
        `/api/v1/voting-sessions/${session.id}/roll-call/check-in`,
        code,
      );
      expect(res.status).toBe(403);
      assertCanonicalError(res);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T2-F22-04: Bug #1 regression — non-scrutineers cannot fetch rotating QR token or publish attendance (403) @m2 @security @bug-fix @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('rcacl');
    const { session, t1 } = await setupRcNeg(adminClient, runId);

    try {
      for (const role of ['delegateNL', 'delegateIT'] as const) {
        const client = await clientAs(role);
        expect(
          (await client.get(`/api/v1/voting-sessions/${session.id}/roll-call/qr-token`)).status,
        ).toBe(403);
        expect(
          (
            await client.post(`/api/v1/voting-sessions/${session.id}/roll-call/results`, {
              presentSeatIds: [t1],
              publish: true,
            })
          ).status,
        ).toBe(403);
      }
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T2-F22-05: Idempotent re-scan returns 200 preserving original presentAt without duplicates @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('rcidem');
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');
    const { session } = await setupRcNeg(adminClient, runId);

    try {
      const code = await readCheckInCode(scrutClient, session.id);

      const first = await nlClient.post<{ presentAt?: string }>(
        `/api/v1/voting-sessions/${session.id}/roll-call/check-in`,
        code,
      );
      expect(first.status).toBe(200);

      const second = await nlClient.post<{ presentAt?: string }>(
        `/api/v1/voting-sessions/${session.id}/roll-call/check-in`,
        code,
      );
      expect(second.status).toBe(200);
      expect(second.body.presentAt).toBe(first.body.presentAt);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T2-F22-06: Self check-in after ROLL_CALL is published returns 409 @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('rcpub');
    const scrutClient = await clientAs('scrutineer');
    const itClient = await clientAs('delegateIT');
    const { session, t1 } = await setupRcNeg(adminClient, runId);

    try {
      const code = await readCheckInCode(scrutClient, session.id);

      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/roll-call/results`, {
            presentSeatIds: [t1],
            publish: true,
          })
        ).status,
      ).toBe(200);

      const lateScan = await itClient.post(
        `/api/v1/voting-sessions/${session.id}/roll-call/check-in`,
        code,
      );
      expect(lateScan.status).toBe(409);
      assertCanonicalError(lateScan);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });
});
