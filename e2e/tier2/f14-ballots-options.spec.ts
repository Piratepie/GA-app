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

test.describe('Tier 2 — F14: Ballots & Options Boundary & Negative', () => {
  test('T2-F14-01: Ballot with < 2 options, blank text, or blank option label is rejected with 400 @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('balneg1');
    const session = await createVotingSession(adminClient, {
      name: `BalNeg ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
    });

    try {
      const invalidPayloads = [
        { ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Only One'] }] },
        { ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: [] }] },
        { ballots: [{ text: '   ', majorityType: 'SIMPLE', options: ['Yes', 'No'] }] },
        { ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', '  '] }] },
      ];

      for (const payload of invalidPayloads) {
        const res = await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, payload);
        expect(res.status).toBe(400);
        assertCanonicalError(res);
      }
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F14-02: Invalid majorityType value is rejected with 400 @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('balneg2');
    const session = await createVotingSession(adminClient, {
      name: `BadMaj ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
    });

    try {
      const res = await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [{ text: 'Q', majorityType: 'UNANIMOUS', options: ['A', 'B'] }],
      });
      expect(res.status).toBe(400);
      assertCanonicalError(res);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F14-03: Mutating ballots AFTER session starts is rejected with 409 @m2 @security', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('ballock');
    const session = await createVotingSession(adminClient, {
      name: `BalLock ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    try {
      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [{ text: 'Initial', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `BL-${runId}`,
                label: `BL ${runId}`,
                weight: 1,
                holderUserId: PERSONAS.delegateNL.id,
              },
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

      const mutate = await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [{ text: 'Tampered', majorityType: 'SIMPLE', options: ['X', 'Y'] }],
      });
      expect(mutate.status).toBe(409);
      assertCanonicalError(mutate);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F14-04: Adding ballots to a ROLL_CALL session is rejected with 400 @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('rcbal');
    const session = await createVotingSession(adminClient, {
      name: `RC ${runId}`,
      type: 'ROLL_CALL',
      isWeighted: false,
    });

    try {
      const res = await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [{ text: 'Not allowed', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
      });
      expect(res.status).toBe(400);
      assertCanonicalError(res);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F14-05: Bug #11 regression — session accepts 55 ballots (> 50 DynamoDB cap) in exact sortOrder @m2 @bug-fix', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('bal55');
    const session = await createVotingSession(adminClient, {
      name: `Bal55 ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
    });

    try {
      const ballots = Array.from({ length: 55 }, (_, i) => ({
        text: `Ballot #${i + 1} ${runId}`,
        majorityType: 'SIMPLE' as const,
        options: ['Option A', 'Option B', 'Option C'],
      }));
      const saveRes = await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots,
      });
      expect([200, 201]).toContain(saveRes.status);

      const detail = await adminClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      expect(detail.status).toBe(200);
      expect(detail.body.ballots).toHaveLength(55);
      expect(detail.body.ballots?.[0]?.text).toBe(`Ballot #1 ${runId}`);
      expect(detail.body.ballots?.[54]?.text).toBe(`Ballot #55 ${runId}`);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
