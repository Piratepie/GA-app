import type { MajorityDto, VotingSessionDto } from '../fixtures/index.js';
import {
  assertCanonicalError,
  createVotingSession,
  deleteVotingSession,
  expect,
  futureIso,
  PERSONAS,
  test,
  uniqueRunId,
  withMajority,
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

const HALF_OF_VOTES_CAST: MajorityDto = {
  id: 'HALF_OF_VOTES_CAST',
  name: 'More than half of the votes cast',
  needed: { numerator: 1, denominator: 2 },
  isInclusive: false,
  countedOver: 'VOTES_CAST',
};
const AT_LEAST_HALF: MajorityDto = {
  id: 'AT_LEAST_HALF',
  name: 'At least half',
  needed: { numerator: 1, denominator: 2 },
  isInclusive: true,
  countedOver: 'VOTES_FOR_OPTIONS',
};

test.describe('Tier 2 — F20: Exact-Fraction Results Edge Cases, Overrides & Access Control', () => {
  test('T2-F20-01: A majority counted over all votes cast includes abstentions, blocking a 40/20/40 win @m2 @invariant @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('excl');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');
    const deClient = await clientAs('restrictedUser');

    const session = await createVotingSession(adminClient, {
      name: `InclAbst ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
    });

    try {
      await withMajority(adminClient, HALF_OF_VOTES_CAST, () =>
        adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
          ballots: [{ text: 'Q', majorityType: HALF_OF_VOTES_CAST.id, options: ['Yes', 'No'] }],
        }),
      );
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          {
            voterIdentifier: `A-${runId}`,
            label: `A ${runId}`,
            weight: 40,
            holderUserId: PERSONAS.delegateNL.id,
          },
          {
            voterIdentifier: `B-${runId}`,
            label: `B ${runId}`,
            weight: 20,
            holderUserId: PERSONAS.delegateIT.id,
          },
          {
            voterIdentifier: `C-${runId}`,
            label: `C ${runId}`,
            weight: 40,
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
        idempotencyKey: `a-${runId}`,
        choices: [{ ballotId: b?.id, optionId: b?.options[0]?.id }],
      });
      await itClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t2?.id,
        idempotencyKey: `b-${runId}`,
        choices: [{ ballotId: b?.id, optionId: b?.options[1]?.id }],
      });
      await deClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t3?.id,
        idempotencyKey: `c-${runId}`,
        choices: [{ ballotId: b?.id, optionId: null }],
      });

      expect((await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      const res = await adminClient.get<ResBody>(`/api/v1/voting-sessions/${session.id}/results`);
      expect(res.status).toBe(200);
      expect(res.body.ballots[0]).toMatchObject({ validWeight: 60, abstainWeight: 40 });
      expect(res.body.ballots[0]?.options[0]?.validPercent).toBe(40);
      expect(res.body.ballots[0]?.winnerOptionId).toBeNull();
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T2-F20-02: The default two thirds beside an own majority of at least half, which accepts exact 50% unique max @m2 @invariant @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('ovr');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');
    const deClient = await clientAs('restrictedUser');

    const session = await createVotingSession(adminClient, {
      name: `StrictOvr ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
    });

    try {
      await withMajority(adminClient, AT_LEAST_HALF, () =>
        adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
          ballots: [
            { text: 'B_23', majorityType: 'TWO_THIRDS', options: ['Yes', 'No'] },
            { text: 'B_50', majorityType: AT_LEAST_HALF.id, options: ['OptA', 'OptB', 'OptC'] },
          ],
        }),
      );
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          {
            voterIdentifier: `A-${runId}`,
            label: `A ${runId}`,
            weight: 50,
            holderUserId: PERSONAS.delegateNL.id,
          },
          {
            voterIdentifier: `B-${runId}`,
            label: `B ${runId}`,
            weight: 30,
            holderUserId: PERSONAS.delegateIT.id,
          },
          {
            voterIdentifier: `C-${runId}`,
            label: `C ${runId}`,
            weight: 20,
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
      const b23 = d.body.ballots?.[0];
      const b50 = d.body.ballots?.[1];
      const [t1, t2, t3] = d.body.tickets ?? [];

      // B_23: Abstain(50), Yes(20 -> wait: 20 vs 10 -> use 50 Abstain + 30? Wait: 20/30 is exact 2/3 only if 50+30+20 -> 50 Abstain, 30? No, 20/(20+10). Let's make B_23: A(50)=Abstain, B(30)=Yes? No, 30/50. Actually let's use weights 20, 10, 10? Wait: for 50/30/20: 50+20? 66.6%? No: 30+20=50. Let's use B(30)+C(20)=50 vs A(50)=50. For exact 2/3 on 50/30/20 -> wait 50+30=80/100. Better: give weights 50, 30, 20 for SIMPLE (50 vs 30 vs 20) and create exact 20 vs 10? We can test B_23 with A(50)=Yes, B(30)=Abstain, C(20)=No -> 50/70. To hit EXACT 2/3 with 3 seats, use weights 40, 20, 20 -> 40/60 = 2/3 AND for SIMPLE: 40 vs 20 vs 20 -> 40/80 = 50% exact!)
      await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t1?.id,
        idempotencyKey: `o1-${runId}`,
        choices: [
          { ballotId: b23?.id, optionId: b23?.options[0]?.id },
          { ballotId: b50?.id, optionId: b50?.options[0]?.id },
        ],
      });
      await itClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t2?.id,
        idempotencyKey: `o2-${runId}`,
        choices: [
          { ballotId: b23?.id, optionId: b23?.options[1]?.id },
          { ballotId: b50?.id, optionId: b50?.options[1]?.id },
        ],
      });
      await deClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t3?.id,
        idempotencyKey: `o3-${runId}`,
        choices: [
          { ballotId: b23?.id, optionId: b23?.options[0]?.id },
          { ballotId: b50?.id, optionId: b50?.options[2]?.id },
        ],
      });

      expect((await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      const res = await adminClient.get<ResBody>(`/api/v1/voting-sessions/${session.id}/results`);
      expect(res.status).toBe(200);
      // B_50: 50 / 30 / 20 with at least half -> 2*50 >= 100 -> OptA wins!
      expect(res.body.ballots.find((b) => b.ballotId === b50?.id)?.winnerOptionId).toBe(
        b50?.options[0]?.id,
      );
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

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
        await adminClient.post(`/api/v1/voting-sessions/${s.id}/voters`, {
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
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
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
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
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
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      await scrutClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
      });
      await scrutClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          {
            voterIdentifier: `A-${runId}`,
            label: `A ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateNL.id,
          },
        ],
      });
      await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
        endsAt: futureIso(20),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      });

      // While in progress: scrutineer cannot preview or publish
      const activePreview = await scrutClient.get(`/api/v1/voting-sessions/${session.id}/results`);
      expect([400, 409]).toContain(activePreview.status);
      assertCanonicalError(activePreview);

      const activePublish = await scrutClient.post(
        `/api/v1/voting-sessions/${session.id}/publish-results`,
      );
      expect([400, 409]).toContain(activePublish.status);
      assertCanonicalError(activePublish);

      // Ended but unpublished: delegate cannot read results or download voters audit
      await scrutClient.post(`/api/v1/voting-sessions/${session.id}/stop`);
      const unpubRes = await delClient.get(`/api/v1/voting-sessions/${session.id}/results`);
      expect(unpubRes.status).toBe(403);
      assertCanonicalError(unpubRes);

      const auditBefore = await delClient.get(
        `/api/v1/voting-sessions/${session.id}/voters/export`,
      );
      expect(auditBefore.status).toBe(403);
      assertCanonicalError(auditBefore);

      // Even after publication, delegate still cannot download Voters Audit
      await scrutClient.post(`/api/v1/voting-sessions/${session.id}/publish-results`);
      const auditAfter = await delClient.get(`/api/v1/voting-sessions/${session.id}/voters/export`);
      expect(auditAfter.status).toBe(403);
      assertCanonicalError(auditAfter);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T2-F20-07: Double-publish guard handles repeated publish-results cleanly without 500 @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('dblpub');
    const scrutClient = await clientAs('scrutineer');
    const session = await createVotingSession(adminClient, {
      name: `DblPub ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      await scrutClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
      });
      await scrutClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          {
            voterIdentifier: `A-${runId}`,
            label: `A ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateNL.id,
          },
        ],
      });
      await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
        endsAt: futureIso(20),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      });
      await scrutClient.post(`/api/v1/voting-sessions/${session.id}/stop`);

      const first = await scrutClient.post(`/api/v1/voting-sessions/${session.id}/publish-results`);
      expect(first.status).toBe(200);

      const second = await scrutClient.post(
        `/api/v1/voting-sessions/${session.id}/publish-results`,
      );
      expect([200, 409]).toContain(second.status);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });
});
