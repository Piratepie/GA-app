import type { VotingSessionDto } from '../fixtures/index.js';
import {
  assertCanonicalError,
  createVotingSession,
  expect,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

async function setupImmNeg(adminClient: Parameters<typeof createVotingSession>[0], runId: string) {
  const session = await createVotingSession(adminClient, {
    name: `ImmNeg ${runId}`,
    type: 'IMMEDIATE',
    isWeighted: true,
    publishedSince: new Date().toISOString(),
    scrutineers: [PERSONAS.scrutineer.id],
  });
  await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
    ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
  });
  await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
    voters: [
      {
        voterIdentifier: `I1-${runId}`,
        label: `I1 ${runId}`,
        weight: 30,
        holderUserId: PERSONAS.delegateNL.id,
      },
      {
        voterIdentifier: `I2-${runId}`,
        label: `I2 ${runId}`,
        weight: 20,
        holderUserId: PERSONAS.delegateIT.id,
      },
    ],
  });
  const d = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
  const b = d.body.ballots?.[0];
  return {
    session: d.body,
    ballotId: b?.id ?? '',
    yesId: b?.options[0]?.id ?? '',
    noId: b?.options[1]?.id ?? '',
    ticketIds: (d.body.tickets ?? []).map((t) => t.id),
  };
}

test.describe('Tier 2 — F21: IMMEDIATE Voting Security & Bug #1 Regression', () => {
  test('T2-F21-01: Bug #1 regression — regular member, dashMgr, oppMgr, and bannedUser CANNOT submit IMMEDIATE results (403) @m2 @security @bug-fix @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('bug1a');
    const { session, ballotId, yesId, noId, ticketIds } = await setupImmNeg(adminClient, runId);

    try {
      for (const role of ['delegateNL', 'dashboardMgr', 'oppMgr', 'bannedUser'] as const) {
        const client = await clientAs(role);
        const res = await client.post(`/api/v1/voting-sessions/${session.id}/immediate-results`, {
          publish: true,
          participantSeatIds: ticketIds,
          ballotCounts: [
            { ballotId, optionWeights: { [yesId]: 30, [noId]: 20 }, abstainWeight: 0 },
          ],
        });
        expect(res.status).toBe(403);
        assertCanonicalError(res);
      }

      const check = await adminClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      expect(check.body.resultsPublished).toBe(false);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F21-02: Bug #1 regression — unassigned scrutineer cannot overwrite IMMEDIATE results (403) @m2 @security @bug-fix @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('bug1b');
    const otherClient = await clientAs('delegateIT');
    const { session, ballotId, yesId, noId, ticketIds } = await setupImmNeg(adminClient, runId);

    try {
      const res = await otherClient.post(
        `/api/v1/voting-sessions/${session.id}/immediate-results`,
        {
          publish: true,
          participantSeatIds: ticketIds,
          ballotCounts: [
            { ballotId, optionWeights: { [yesId]: 30, [noId]: 20 }, abstainWeight: 0 },
          ],
        },
      );
      expect(res.status).toBe(403);
      assertCanonicalError(res);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F21-03: Counts exceeding totalSessionWeight, negative counts, or floats are rejected with 400 @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('immbnd');
    const scrutClient = await clientAs('scrutineer');
    const { session, ballotId, yesId, noId, ticketIds } = await setupImmNeg(adminClient, runId);

    try {
      const invalidCases = [
        { [yesId]: 40, [noId]: 20 }, // 60 > 50
        { [yesId]: -5, [noId]: 10 },
        { [yesId]: 10.5, [noId]: 10 },
      ];

      for (const optionWeights of invalidCases) {
        const res = await scrutClient.post(
          `/api/v1/voting-sessions/${session.id}/immediate-results`,
          {
            publish: false,
            participantSeatIds: ticketIds,
            ballotCounts: [{ ballotId, optionWeights, abstainWeight: 0 }],
          },
        );
        expect(res.status).toBe(400);
        assertCanonicalError(res);
      }
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F21-04: Published IMMEDIATE results are immutable (409 on overwrite attempt) @m2 @security', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('immimmut');
    const scrutClient = await clientAs('scrutineer');
    const { session, ballotId, yesId, noId, ticketIds } = await setupImmNeg(adminClient, runId);

    try {
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/immediate-results`, {
            publish: true,
            participantSeatIds: ticketIds,
            ballotCounts: [
              { ballotId, optionWeights: { [yesId]: 30, [noId]: 20 }, abstainWeight: 0 },
            ],
          })
        ).status,
      ).toBe(200);

      const overwrite = await adminClient.post(
        `/api/v1/voting-sessions/${session.id}/immediate-results`,
        {
          publish: true,
          participantSeatIds: ticketIds,
          ballotCounts: [
            { ballotId, optionWeights: { [yesId]: 10, [noId]: 40 }, abstainWeight: 0 },
          ],
        },
      );
      expect(overwrite.status).toBe(409);
      assertCanonicalError(overwrite);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F21-05: Calling /immediate-results on FORM_SECRET or ROLL_CALL session returns 400 @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('immtype');
    const sFs = await createVotingSession(adminClient, {
      name: `FS ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
    });
    const sRc = await createVotingSession(adminClient, {
      name: `RC ${runId}`,
      type: 'ROLL_CALL',
      isWeighted: false,
    });

    try {
      for (const s of [sFs, sRc]) {
        const res = await adminClient.post(`/api/v1/voting-sessions/${s.id}/immediate-results`, {
          publish: false,
          participantSeatIds: [],
          ballotCounts: [],
        });
        expect(res.status).toBe(400);
        assertCanonicalError(res);
      }
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${sFs.id}`);
      await adminClient.delete(`/api/v1/voting-sessions/${sRc.id}`);
    }
  });
});
