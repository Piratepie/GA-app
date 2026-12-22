import type { VotingSessionDto } from '../fixtures/index.js';
import {
  createVotingSession,
  expect,
  futureIso,
  PERSONAS,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 3 — T3-20: Voting Majority Rules Override (Global Default vs Per-Session Override)', () => {
    test('T3-20: Global defaults vs per-session majorityRulesOverride produce exact statutory BigInt outcomes @m2 @invariant @bug-fix', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('t320');
      const nlClient = await clientAs('delegateNL');
      const itClient = await clientAs('delegateIT');
      const deClient = await clientAs('restrictedUser');

      await withConfigBackup(adminClient, async () => {
        // Session A: global defaults (excludeAbstentions: true, simpleStrict: true, twoThirdsInclusive: true)
        const sA = await createVotingSession(adminClient, {
          name: `T320A ${runId}`,
          type: 'FORM_SECRET',
          isWeighted: true,
          publishedSince: new Date().toISOString(),
        });
        // Session B: per-session override (excludeAbstentions: false, simpleStrict: false, twoThirdsInclusive: false)
        const sB = await createVotingSession(adminClient, {
          name: `T320B ${runId}`,
          type: 'FORM_SECRET',
          isWeighted: true,
          publishedSince: new Date().toISOString(),
          majorityRulesOverride: {
            excludeAbstentions: false,
            simpleStrict: false,
            twoThirdsInclusive: false,
          },
        });

        try {
          // Session A: NL=5, IT=5, DE=5 -> SIMPLE 5 vs 5 + 5 Abstain = null; TWO_THIRDS 10 vs 5 = Opt1 wins (inclusive 2/3)
          expect(
            (
              await adminClient.put(`/api/v1/voting-sessions/${sA.id}/ballots`, {
                ballots: [
                  { text: 'A_SIMPLE', majorityType: 'SIMPLE', options: ['Opt1', 'Opt2'] },
                  { text: 'A_23', majorityType: 'TWO_THIRDS', options: ['Opt1', 'Opt2'] },
                ],
              })
            ).status,
          ).toBe(200);
          expect(
            (
              await adminClient.post(`/api/v1/voting-sessions/${sA.id}/voters`, {
                voters: [
                  {
                    voterIdentifier: `A1-${runId}`,
                    label: `A1 ${runId}`,
                    weight: 5,
                    holderUserId: PERSONAS.delegateNL.id,
                  },
                  {
                    voterIdentifier: `A2-${runId}`,
                    label: `A2 ${runId}`,
                    weight: 5,
                    holderUserId: PERSONAS.delegateIT.id,
                  },
                  {
                    voterIdentifier: `A3-${runId}`,
                    label: `A3 ${runId}`,
                    weight: 5,
                    holderUserId: PERSONAS.restrictedUser.id,
                  },
                ],
              })
            ).status,
          ).toBe(201);
          expect(
            (
              await adminClient.post(`/api/v1/voting-sessions/${sA.id}/start`, {
                endsAt: futureIso(20),
                timezone: 'Europe/Brussels',
                sendOpenEmail: false,
              })
            ).status,
          ).toBe(200);

          const dA = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${sA.id}`);
          expect(dA.status).toBe(200);
          const [aB1, aB2] = dA.body.ballots ?? [];
          const [aT1, aT2, aT3] = dA.body.tickets ?? [];
          expect(
            (
              await nlClient.post(`/api/v1/voting-sessions/${sA.id}/vote`, {
                ticketId: aT1?.id,
                idempotencyKey: `a1-${runId}`,
                choices: [
                  { ballotId: aB1?.id, optionId: aB1?.options[0]?.id },
                  { ballotId: aB2?.id, optionId: aB2?.options[0]?.id },
                ],
              })
            ).status,
          ).toBe(200);
          expect(
            (
              await itClient.post(`/api/v1/voting-sessions/${sA.id}/vote`, {
                ticketId: aT2?.id,
                idempotencyKey: `a2-${runId}`,
                choices: [
                  { ballotId: aB1?.id, optionId: aB1?.options[1]?.id },
                  { ballotId: aB2?.id, optionId: aB2?.options[0]?.id },
                ],
              })
            ).status,
          ).toBe(200);
          expect(
            (
              await deClient.post(`/api/v1/voting-sessions/${sA.id}/vote`, {
                ticketId: aT3?.id,
                idempotencyKey: `a3-${runId}`,
                choices: [
                  { ballotId: aB1?.id, optionId: null },
                  { ballotId: aB2?.id, optionId: aB2?.options[1]?.id },
                ],
              })
            ).status,
          ).toBe(200);
          expect((await adminClient.post(`/api/v1/voting-sessions/${sA.id}/stop`)).status).toBe(
            200,
          );

          const rA = await adminClient.get<{ ballots: Array<{ winnerOptionId: string | null }> }>(
            `/api/v1/voting-sessions/${sA.id}/results`,
          );
          expect(rA.status).toBe(200);
          expect(rA.body.ballots[0]?.winnerOptionId).toBeNull();
          expect(rA.body.ballots[1]?.winnerOptionId).toBe(aB2?.options[0]?.id);

          // Session B: NL=2, IT=1 -> TWO_THIRDS exact 2/3 with twoThirdsInclusive=false -> null!
          expect(
            (
              await adminClient.put(`/api/v1/voting-sessions/${sB.id}/ballots`, {
                ballots: [
                  { text: 'B_STRICT23', majorityType: 'TWO_THIRDS', options: ['Opt1', 'Opt2'] },
                ],
              })
            ).status,
          ).toBe(200);
          expect(
            (
              await adminClient.post(`/api/v1/voting-sessions/${sB.id}/voters`, {
                voters: [
                  {
                    voterIdentifier: `B1-${runId}`,
                    label: `B1 ${runId}`,
                    weight: 2,
                    holderUserId: PERSONAS.delegateNL.id,
                  },
                  {
                    voterIdentifier: `B2-${runId}`,
                    label: `B2 ${runId}`,
                    weight: 1,
                    holderUserId: PERSONAS.delegateIT.id,
                  },
                ],
              })
            ).status,
          ).toBe(201);
          expect(
            (
              await adminClient.post(`/api/v1/voting-sessions/${sB.id}/start`, {
                endsAt: futureIso(20),
                timezone: 'Europe/Brussels',
                sendOpenEmail: false,
              })
            ).status,
          ).toBe(200);
          const dB = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${sB.id}`);
          expect(dB.status).toBe(200);
          const bB1 = dB.body.ballots?.[0];
          const [bT1, bT2] = dB.body.tickets ?? [];
          expect(
            (
              await nlClient.post(`/api/v1/voting-sessions/${sB.id}/vote`, {
                ticketId: bT1?.id,
                idempotencyKey: `b1-${runId}`,
                choices: [{ ballotId: bB1?.id, optionId: bB1?.options[0]?.id }],
              })
            ).status,
          ).toBe(200);
          expect(
            (
              await itClient.post(`/api/v1/voting-sessions/${sB.id}/vote`, {
                ticketId: bT2?.id,
                idempotencyKey: `b2-${runId}`,
                choices: [{ ballotId: bB1?.id, optionId: bB1?.options[1]?.id }],
              })
            ).status,
          ).toBe(200);
          expect((await adminClient.post(`/api/v1/voting-sessions/${sB.id}/stop`)).status).toBe(
            200,
          );

          const rB = await adminClient.get<{ ballots: Array<{ winnerOptionId: string | null }> }>(
            `/api/v1/voting-sessions/${sB.id}/results`,
          );
          expect(rB.status).toBe(200);
          expect(rB.body.ballots[0]?.winnerOptionId).toBeNull();
        } finally {
          await adminClient.delete(`/api/v1/voting-sessions/${sA.id}`);
          await adminClient.delete(`/api/v1/voting-sessions/${sB.id}`);
        }
      });
    });
  });
