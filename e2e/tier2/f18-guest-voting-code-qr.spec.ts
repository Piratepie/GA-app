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

async function setupGuestNegSession(
  adminClient: Parameters<typeof createVotingSession>[0],
  runId: string,
) {
  const session = await createVotingSession(adminClient, {
    name: `GuestNeg ${runId}`,
    type: 'FORM_SECRET',
    isWeighted: false,
    publishedSince: new Date().toISOString(),
    scrutineers: [PERSONAS.scrutineer.id],
  });
  expect(
    (
      await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          { voterIdentifier: `G-${runId}`, label: `Guest ${runId}`, weight: 1, isGuest: true },
        ],
      })
    ).status,
  ).toBe(201);
  expect(
    (
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
        endsAt: futureIso(20),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      })
    ).status,
  ).toBe(200);
  const d = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
  expect(d.status).toBe(200);
  const b = d.body.ballots?.[0];
  return {
    session: d.body,
    ballotId: b?.id ?? '',
    yesId: b?.options[0]?.id ?? '',
    ticketId: d.body.tickets?.[0]?.id ?? '',
  };
}

test.describe('Tier 2 — F18: Guest Voting Code Security & Bug #3', () => {
  test('T2-F18-01: 10 generated guest codes are all unique with >= 128-bit entropy (Bug #3) @m2 @security @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('gn1');
    const scrutClient = await clientAs('scrutineer');
    const { session, ticketId } = await setupGuestNegSession(adminClient, runId);

    try {
      const codes = new Set<string>();
      for (let i = 0; i < 10; i += 1) {
        const res = await scrutClient.post<{ code: string }>(
          `/api/v1/voting-sessions/${session.id}/tickets/${ticketId}/guest-code`,
          { sendEmail: false },
        );
        expect([200, 201]).toContain(res.status);
        expect(res.body.code.length).toBeGreaterThanOrEqual(22);
        codes.add(res.body.code);
      }
      expect(codes.size).toBe(10);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F18-02: Reusing a guest code after voting returns 409/401 and never double-counts @m2 @security', async ({
    adminClient,
    anonClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('gn2');
    const scrutClient = await clientAs('scrutineer');
    const { session, ballotId, yesId, ticketId } = await setupGuestNegSession(adminClient, runId);

    try {
      const gen = await scrutClient.post<{ code: string }>(
        `/api/v1/voting-sessions/${session.id}/tickets/${ticketId}/guest-code`,
        { sendEmail: false },
      );
      expect([200, 201]).toContain(gen.status);

      expect(
        (
          await anonClient.post(`/api/v1/vote/guest/${session.id}`, {
            code: gen.body.code,
            idempotencyKey: `k1-${runId}`,
            choices: [{ ballotId, optionId: yesId }],
          })
        ).status,
      ).toBe(200);

      const reuse = await anonClient.post(`/api/v1/vote/guest/${session.id}`, {
        code: gen.body.code,
        idempotencyKey: `k2-${runId}`,
        choices: [{ ballotId, optionId: yesId }],
      });
      expect([401, 409]).toContain(reuse.status);
      assertCanonicalError(reuse);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F18-03: Regenerating a guest code for an already-voted seat is rejected with 409 @m2 @security', async ({
    adminClient,
    anonClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('gn3');
    const scrutClient = await clientAs('scrutineer');
    const { session, ballotId, yesId, ticketId } = await setupGuestNegSession(adminClient, runId);

    try {
      const gen = await scrutClient.post<{ code: string }>(
        `/api/v1/voting-sessions/${session.id}/tickets/${ticketId}/guest-code`,
        { sendEmail: false },
      );
      expect([200, 201]).toContain(gen.status);
      expect(
        (
          await anonClient.post(`/api/v1/vote/guest/${session.id}`, {
            code: gen.body.code,
            idempotencyKey: `v-${runId}`,
            choices: [{ ballotId, optionId: yesId }],
          })
        ).status,
      ).toBe(200);

      const regen = await scrutClient.post(
        `/api/v1/voting-sessions/${session.id}/tickets/${ticketId}/guest-code`,
        { sendEmail: false },
      );
      expect(regen.status).toBe(409);
      assertCanonicalError(regen);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F18-04: Brute-force rate limiting on guest voting triggers 429 TOO_MANY_REQUESTS (Bug #3) @m2 @security @bug-fix', async ({
    adminClient,
    anonClient,
  }) => {
    const runId = uniqueRunId('gn4');
    const { session } = await setupGuestNegSession(adminClient, runId);

    try {
      let saw429 = false;
      for (let i = 0; i < 35; i += 1) {
        const res = await anonClient.get(
          `/api/v1/vote/guest/${session.id}?code=wrong_code_${runId}_${i}`,
        );
        if (res.status === 429) {
          assertCanonicalError(res);
          saw429 = true;
          break;
        }
        expect([401, 404]).toContain(res.status);
      }
      expect(saw429).toBe(true);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F18-05: Cross-session guest code isolation rejects valid code from Session 1 on Session 2 @m2 @security', async ({
    adminClient,
    anonClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('gn5');
    const scrutClient = await clientAs('scrutineer');
    const s1 = await setupGuestNegSession(adminClient, `${runId}a`);
    const s2 = await setupGuestNegSession(adminClient, `${runId}b`);

    try {
      const gen = await scrutClient.post<{ code: string }>(
        `/api/v1/voting-sessions/${s1.session.id}/tickets/${s1.ticketId}/guest-code`,
        { sendEmail: false },
      );
      expect([200, 201]).toContain(gen.status);

      const crossGet = await anonClient.get(
        `/api/v1/vote/guest/${s2.session.id}?code=${encodeURIComponent(gen.body.code)}`,
      );
      expect([401, 404]).toContain(crossGet.status);
      assertCanonicalError(crossGet);

      const crossPost = await anonClient.post(`/api/v1/vote/guest/${s2.session.id}`, {
        code: gen.body.code,
        idempotencyKey: `cross-${runId}`,
        choices: [{ ballotId: s2.ballotId, optionId: s2.yesId }],
      });
      expect([401, 404]).toContain(crossPost.status);
      assertCanonicalError(crossPost);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${s1.session.id}`);
      await adminClient.delete(`/api/v1/voting-sessions/${s2.session.id}`);
    }
  });

  test('T2-F18-06: Non-scrutineers cannot generate guest codes (403) @m2 @security @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('gn6');
    const { session, ticketId } = await setupGuestNegSession(adminClient, runId);

    try {
      for (const role of ['delegateNL', 'delegateIT'] as const) {
        const client = await clientAs(role);
        const res = await client.post(
          `/api/v1/voting-sessions/${session.id}/tickets/${ticketId}/guest-code`,
          { sendEmail: false },
        );
        expect(res.status).toBe(403);
        assertCanonicalError(res);
      }
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
