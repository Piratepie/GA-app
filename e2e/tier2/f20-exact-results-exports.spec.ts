import type { VotingSessionDto } from '../fixtures/index.js';
import {
  assertCanonicalError,
  createVotingSession,
  deleteVotingSession,
  expect,
  futureIso,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

interface ResBallot {
  ballotId: string;
  validWeight: number;
  abstainWeight: number;
  winnerOptionId: string | null;
  metThreshold: boolean;
  options: Array<{ optionId: string; weight: number; rawPercent?: number; validPercent?: number }>;
}

interface ResBody {
  totalSessionWeight: number;
  castWeight: number;
  absentWeight: number;
  ballots: ResBallot[];
}

test.describe('Tier 2 — F20: Exact-Fraction Results Edge Cases, Overrides & Access Control', () => {
  test('T2-F20-03: All voters abstain (W_valid=0) and zero votes cast (W_cast=0) yield zero NaN and winner=null @m2 @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('zdiv');
    const nlClient = await clientAs('delegateNL');

    const sAbst = await createVotingSession(adminClient, {
      name: `AllAbst ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });
    const sEmpty = await createVotingSession(adminClient, {
      name: `ZeroCast ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    try {
      for (const s of [sAbst, sEmpty]) {
        await adminClient.put(`/api/v1/voting-sessions/${s.id}/ballots`, {
          ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
        });
        await adminClient.post(`/api/v1/seat-lists/${s.id}/seats`, {
          voters: [
            {
              voterIdentifier: `Z-${s.id}`,
              label: `Z ${s.id}`,
              weight: 1,
              holderUserId: PERSONAS.delegateNL.id,
            },
          ],
        });
        await adminClient.post(`/api/v1/voting-sessions/${s.id}/start`, {
          endsAt: futureIso(20),
          timezone: 'Europe/Brussels',
          sendOpenEmail: false,
        });
      }

      const dAbst = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${sAbst.id}`);
      await nlClient.post(`/api/v1/voting-sessions/${sAbst.id}/vote`, {
        ticketId: dAbst.body.tickets?.[0]?.id,
        idempotencyKey: `ab-${runId}`,
        choices: [{ ballotId: dAbst.body.ballots?.[0]?.id, optionId: null }],
      });

      await adminClient.post(`/api/v1/voting-sessions/${sAbst.id}/stop`);
      await adminClient.post(`/api/v1/voting-sessions/${sEmpty.id}/stop`);

      const rAbst = await adminClient.get<ResBody>(`/api/v1/voting-sessions/${sAbst.id}/results`);
      expect(rAbst.status).toBe(200);
      expect(rAbst.body.ballots[0]?.validWeight).toBe(0);
      expect(rAbst.body.ballots[0]?.winnerOptionId).toBeNull();
      expect(rAbst.rawText).not.toContain('NaN');

      const rEmpty = await adminClient.get<ResBody>(`/api/v1/voting-sessions/${sEmpty.id}/results`);
      expect(rEmpty.status).toBe(200);
      expect(rEmpty.body.absentWeight).toBe(rEmpty.body.totalSessionWeight);
      expect(rEmpty.body.ballots[0]?.winnerOptionId).toBeNull();
      expect(rEmpty.rawText).not.toContain('NaN');
    } finally {
      await deleteVotingSession(adminClient, sAbst.id);
      await deleteVotingSession(adminClient, sEmpty.id);
    }
  });

  test('T2-F20-04: Exact tie on RELATIVE plurality (30 vs 30 vs 10) produces winnerOptionId=null @m2 @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('reltie');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');
    const deClient = await clientAs('restrictedUser');

    const session = await createVotingSession(adminClient, {
      name: `RelTie ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
    });

    try {
      await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [{ text: 'Q', majorityType: 'RELATIVE', options: ['A', 'B', 'C'] }],
      });
      await adminClient.post(`/api/v1/seat-lists/${session.id}/seats`, {
        voters: [
          {
            voterIdentifier: `1-${runId}`,
            label: `1 ${runId}`,
            weight: 30,
            holderUserId: PERSONAS.delegateNL.id,
          },
          {
            voterIdentifier: `2-${runId}`,
            label: `2 ${runId}`,
            weight: 30,
            holderUserId: PERSONAS.delegateIT.id,
          },
          {
            voterIdentifier: `3-${runId}`,
            label: `3 ${runId}`,
            weight: 10,
            holderUserId: PERSONAS.restrictedUser.id,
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
      const [t1, t2, t3] = d.body.tickets ?? [];

      await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t1?.id,
        idempotencyKey: `t1-${runId}`,
        choices: [{ ballotId: b?.id, optionId: b?.options[0]?.id }],
      });
      await itClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t2?.id,
        idempotencyKey: `t2-${runId}`,
        choices: [{ ballotId: b?.id, optionId: b?.options[1]?.id }],
      });
      await deClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t3?.id,
        idempotencyKey: `t3-${runId}`,
        choices: [{ ballotId: b?.id, optionId: b?.options[2]?.id }],
      });

      await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`);
      const res = await adminClient.get<ResBody>(`/api/v1/voting-sessions/${session.id}/results`);
      expect(res.status).toBe(200);
      expect(res.body.ballots[0]?.winnerOptionId).toBeNull();
      expect(res.body.ballots[0]?.metThreshold).toBe(false);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T2-F20-05: Large BigInt weights (5 x 999,999 = 4,999,995) aggregate with zero overflow @m2 @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('bigw');
    const nlClient = await clientAs('delegateNL');

    const session = await createVotingSession(adminClient, {
      name: `BigWeights ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
    });

    try {
      await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [{ text: 'Big', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
      });
      await adminClient.post(`/api/v1/seat-lists/${session.id}/seats`, {
        voters: Array.from({ length: 5 }, (_, i) => ({
          voterIdentifier: `BW${i}-${runId}`,
          label: `BW ${i} ${runId}`,
          weight: 999_999,
          holderUserId: PERSONAS.delegateNL.id,
        })),
      });
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
        endsAt: futureIso(20),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      });

      const d = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
      const b = d.body.ballots?.[0];
      const tickets = d.body.tickets ?? [];

      for (let i = 0; i < 5; i += 1) {
        const optId = i < 3 ? b?.options[0]?.id : b?.options[1]?.id;
        expect(
          (
            await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
              ticketId: tickets[i]?.id,
              idempotencyKey: `bw-${i}-${runId}`,
              choices: [{ ballotId: b?.id, optionId: optId }],
            })
          ).status,
        ).toBe(200);
      }

      await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`);
      const res = await adminClient.get<ResBody>(`/api/v1/voting-sessions/${session.id}/results`);
      expect(res.status).toBe(200);
      expect(res.body.totalSessionWeight).toBe(4_999_995);
      expect(res.body.absentWeight).toBe(0);
      expect(res.body.ballots[0]?.options[0]?.weight).toBe(2_999_997);
      expect(res.body.ballots[0]?.options[1]?.weight).toBe(1_999_998);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T2-F20-06: Access control — no preview during active vote, no unpublished results for delegate, no Voters Audit for delegate @m2 @security @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('resacl');
    const scrutClient = await clientAs('scrutineer');
    const delClient = await clientAs('delegateNL');

    const session = await createVotingSession(adminClient, {
      name: `ResACL ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    try {
      await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
      });
      await adminClient.post(`/api/v1/seat-lists/${session.id}/seats`, {
        voters: [
          {
            voterIdentifier: `A-${runId}`,
            label: `A ${runId}`,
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

      // While in progress: scrutineer cannot preview or publish
      const activePreview = await scrutClient.get(`/api/v1/voting-sessions/${session.id}/results`);
      expect([400, 409]).toContain(activePreview.status);
      assertCanonicalError(activePreview);

      const activePublish = await adminClient.post(
        `/api/v1/voting-sessions/${session.id}/publish-results`,
      );
      expect([400, 409]).toContain(activePublish.status);
      assertCanonicalError(activePublish);

      // Ended but unpublished: delegate cannot read results or download voters audit
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`);
      const unpubRes = await delClient.get(`/api/v1/voting-sessions/${session.id}/results`);
      expect(unpubRes.status).toBe(403);
      assertCanonicalError(unpubRes);

      const auditBefore = await delClient.get(
        `/api/v1/voting-sessions/${session.id}/voters/export`,
      );
      expect(auditBefore.status).toBe(403);
      assertCanonicalError(auditBefore);

      // Even after publication, delegate still cannot download Voters Audit
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/publish-results`);
      const auditAfter = await delClient.get(`/api/v1/voting-sessions/${session.id}/voters/export`);
      expect(auditAfter.status).toBe(403);
      assertCanonicalError(auditAfter);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T2-F20-07: Double-publish guard handles repeated publish-results cleanly without 500 @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('dblpub');
    const session = await createVotingSession(adminClient, {
      name: `DblPub ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    try {
      await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
      });
      await adminClient.post(`/api/v1/seat-lists/${session.id}/seats`, {
        voters: [
          {
            voterIdentifier: `A-${runId}`,
            label: `A ${runId}`,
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
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`);

      const first = await adminClient.post(`/api/v1/voting-sessions/${session.id}/publish-results`);
      expect(first.status).toBe(200);

      const second = await adminClient.post(
        `/api/v1/voting-sessions/${session.id}/publish-results`,
      );
      expect([200, 409]).toContain(second.status);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });
});
