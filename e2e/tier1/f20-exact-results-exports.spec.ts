import type { VotingSessionDto } from '../fixtures/index.js';
import {
  createVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginViaCasUI,
  PERSONAS,
  parseXlsxBuffer,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

interface ComputedBallotDto {
  ballotId: string;
  validWeight: number;
  abstainWeight: number;
  winnerOptionId: string | null;
  metThreshold: boolean;
}

interface ComputedResultsDto {
  totalSessionWeight: number;
  castWeight: number;
  absentWeight: number;
  ballots: ComputedBallotDto[];
}

test.describe('Tier 1 — F20: Exact-Fraction Results, Publication & ExcelJS Exports', () => {
  test('T1-F20-01: Exact-fraction SIMPLE majority — 51 vs 49 wins; 50 vs 50 has no winner (Bug #12) @m2 @invariant @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('math1');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');
    const deClient = await clientAs('restrictedUser');

    const session = await createVotingSession(adminClient, {
      name: `SimpleMath ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
    });

    try {
      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [
              { text: 'B_WIN', majorityType: 'SIMPLE', options: ['Yes', 'No'] },
              { text: 'B_TIE', majorityType: 'SIMPLE', options: ['Yes', 'No'] },
            ],
          })
        ).status,
      ).toBe(200);
      expect(
        (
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
                weight: 1,
                holderUserId: PERSONAS.delegateNL.id,
              },
              {
                voterIdentifier: `C-${runId}`,
                label: `C ${runId}`,
                weight: 49,
                holderUserId: PERSONAS.delegateIT.id,
              },
              {
                voterIdentifier: `D-${runId}`,
                label: `D ${runId}`,
                weight: 20,
                holderUserId: PERSONAS.restrictedUser.id,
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

      const d = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
      const bWin = d.body.ballots?.[0];
      const bTie = d.body.ballots?.[1];
      const tA = d.body.tickets?.find((t) => t.voterIdentifier === `A-${runId}`);
      const tB = d.body.tickets?.find((t) => t.voterIdentifier === `B-${runId}`);
      const tC = d.body.tickets?.find((t) => t.voterIdentifier === `C-${runId}`);
      const tD = d.body.tickets?.find((t) => t.voterIdentifier === `D-${runId}`);

      // B_WIN: 50+1=51 Yes, 49 No, 20 Abstain -> Yes wins (2*51 > 100)
      // B_TIE: 50 Yes, 1+49=50 No, 20 Abstain -> Tie (2*50 not > 100)
      await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: tA?.id,
        idempotencyKey: `a-${runId}`,
        choices: [
          { ballotId: bWin?.id, optionId: bWin?.options[0]?.id },
          { ballotId: bTie?.id, optionId: bTie?.options[0]?.id },
        ],
      });
      await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: tB?.id,
        idempotencyKey: `b-${runId}`,
        choices: [
          { ballotId: bWin?.id, optionId: bWin?.options[0]?.id },
          { ballotId: bTie?.id, optionId: bTie?.options[1]?.id },
        ],
      });
      await itClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: tC?.id,
        idempotencyKey: `c-${runId}`,
        choices: [
          { ballotId: bWin?.id, optionId: bWin?.options[1]?.id },
          { ballotId: bTie?.id, optionId: bTie?.options[1]?.id },
        ],
      });
      await deClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: tD?.id,
        idempotencyKey: `d-${runId}`,
        choices: [
          { ballotId: bWin?.id, optionId: null },
          { ballotId: bTie?.id, optionId: null },
        ],
      });

      expect((await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      const res = await adminClient.get<ComputedResultsDto>(
        `/api/v1/voting-sessions/${session.id}/results`,
      );
      expect(res.status).toBe(200);
      expect(res.body.castWeight + res.body.absentWeight).toBe(res.body.totalSessionWeight);

      const winRes = res.body.ballots.find((b) => b.ballotId === bWin?.id);
      const tieRes = res.body.ballots.find((b) => b.ballotId === bTie?.id);
      expect(winRes?.validWeight).toBe(100);
      expect(winRes?.winnerOptionId).toBe(bWin?.options[0]?.id);
      expect(tieRes?.validWeight).toBe(100);
      expect(tieRes?.winnerOptionId).toBeNull();
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F20-02: Exact BigInt TWO_THIRDS — 666666/999999 wins, 666665/999999 fails (Bug #12) @m2 @invariant @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('math2');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');
    const deClient = await clientAs('restrictedUser');

    const session = await createVotingSession(adminClient, {
      name: `TwoThirds ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
      majorityRulesOverride: {
        excludeAbstentions: true,
        simpleStrict: true,
        twoThirdsInclusive: true,
      },
    });

    try {
      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [
              { text: 'B_EXACT', majorityType: 'TWO_THIRDS', options: ['Yes', 'No'] },
              { text: 'B_SHORT', majorityType: 'TWO_THIRDS', options: ['Yes', 'No'] },
            ],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `S1-${runId}`,
                label: `S1 ${runId}`,
                weight: 666_665,
                holderUserId: PERSONAS.delegateNL.id,
              },
              {
                voterIdentifier: `S2-${runId}`,
                label: `S2 ${runId}`,
                weight: 1,
                holderUserId: PERSONAS.delegateIT.id,
              },
              {
                voterIdentifier: `S3-${runId}`,
                label: `S3 ${runId}`,
                weight: 333_333,
                holderUserId: PERSONAS.restrictedUser.id,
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

      const d = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
      const bExact = d.body.ballots?.[0];
      const bShort = d.body.ballots?.[1];
      const t1 = d.body.tickets?.find((t) => t.voterIdentifier === `S1-${runId}`);
      const t2 = d.body.tickets?.find((t) => t.voterIdentifier === `S2-${runId}`);
      const t3 = d.body.tickets?.find((t) => t.voterIdentifier === `S3-${runId}`);

      await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t1?.id,
        idempotencyKey: `tt1-${runId}`,
        choices: [
          { ballotId: bExact?.id, optionId: bExact?.options[0]?.id },
          { ballotId: bShort?.id, optionId: bShort?.options[0]?.id },
        ],
      });
      await itClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t2?.id,
        idempotencyKey: `tt2-${runId}`,
        choices: [
          { ballotId: bExact?.id, optionId: bExact?.options[0]?.id },
          { ballotId: bShort?.id, optionId: bShort?.options[1]?.id },
        ],
      });
      await deClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t3?.id,
        idempotencyKey: `tt3-${runId}`,
        choices: [
          { ballotId: bExact?.id, optionId: bExact?.options[1]?.id },
          { ballotId: bShort?.id, optionId: bShort?.options[1]?.id },
        ],
      });

      expect((await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      const res = await adminClient.get<ComputedResultsDto>(
        `/api/v1/voting-sessions/${session.id}/results`,
      );
      expect(res.status).toBe(200);
      expect(res.body.ballots.find((b) => b.ballotId === bExact?.id)?.winnerOptionId).toBe(
        bExact?.options[0]?.id,
      );
      expect(res.body.ballots.find((b) => b.ballotId === bShort?.id)?.winnerOptionId).toBeNull();
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F20-03: RELATIVE plurality wins with unique highest weight below 50% (40 / 35 / 25) @m2 @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('rel');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');
    const deClient = await clientAs('restrictedUser');

    const session = await createVotingSession(adminClient, {
      name: `Relative ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
    });

    try {
      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [
              { text: 'Chair', majorityType: 'RELATIVE', options: ['Cand A', 'Cand B', 'Cand C'] },
            ],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `V1-${runId}`,
                label: `V1 ${runId}`,
                weight: 40,
                holderUserId: PERSONAS.delegateNL.id,
              },
              {
                voterIdentifier: `V2-${runId}`,
                label: `V2 ${runId}`,
                weight: 35,
                holderUserId: PERSONAS.delegateIT.id,
              },
              {
                voterIdentifier: `V3-${runId}`,
                label: `V3 ${runId}`,
                weight: 25,
                holderUserId: PERSONAS.restrictedUser.id,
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

      const d = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
      const b = d.body.ballots?.[0];
      const [t1, t2, t3] = d.body.tickets ?? [];

      await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t1?.id,
        idempotencyKey: `r1-${runId}`,
        choices: [{ ballotId: b?.id, optionId: b?.options[0]?.id }],
      });
      await itClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t2?.id,
        idempotencyKey: `r2-${runId}`,
        choices: [{ ballotId: b?.id, optionId: b?.options[1]?.id }],
      });
      await deClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t3?.id,
        idempotencyKey: `r3-${runId}`,
        choices: [{ ballotId: b?.id, optionId: b?.options[2]?.id }],
      });

      expect((await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      const res = await adminClient.get<ComputedResultsDto>(
        `/api/v1/voting-sessions/${session.id}/results`,
      );
      expect(res.status).toBe(200);
      expect(res.body.ballots[0]?.validWeight).toBe(100);
      expect(res.body.ballots[0]?.winnerOptionId).toBe(b?.options[0]?.id);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F20-04: Scrutineer previews & publishes FORM_PUBLIC results and member views charts & breakdown in UI @m2 @ui', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('pubui');
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');

    const session = await createVotingSession(adminClient, {
      name: `UIResults ${runId}`,
      type: 'FORM_PUBLIC',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      expect(
        (
          await scrutClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [{ text: `Motion ${runId}`, majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `NL-${runId}`,
                label: `ESN NL ${runId}`,
                weight: 1,
                holderUserId: PERSONAS.delegateNL.id,
              },
              {
                voterIdentifier: `IT-${runId}`,
                label: `ESN IT ${runId}`,
                weight: 1,
                holderUserId: PERSONAS.delegateIT.id,
              },
            ],
          })
        ).status,
      ).toBe(201);
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
            endsAt: futureIso(20),
            timezone: 'Europe/Brussels',
            sendOpenEmail: false,
          })
        ).status,
      ).toBe(200);

      const d = await scrutClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
      const b = d.body.ballots?.[0];
      const nlTicket = d.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateNL.id);

      await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: nlTicket?.id,
        idempotencyKey: `ui-${runId}`,
        choices: [{ ballotId: b?.id, optionId: b?.options[0]?.id }],
      });
      expect((await scrutClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      expect((await scrutClient.get(`/api/v1/voting-sessions/${session.id}/results`)).status).toBe(
        200,
      );
      const pubRes = await scrutClient.post<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}/publish-results`,
      );
      expect(pubRes.status).toBe(200);
      expect(pubRes.body.resultsPublished).toBe(true);

      const context = await browser.newContext();
      const page = await context.newPage();
      try {
        await loginViaCasUI(page, PERSONAS.delegateNL.id);
        await page.goto(`${e2eEnv.baseUrl}/voting/${session.id}`);
        await expect(page.getByText(`Motion ${runId}`)).toBeVisible();
        await expect(page.getByText(/valid votes/i)).toBeVisible();
      } finally {
        await context.close();
      }
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F20-05: ExcelJS Results .xlsx and Voters Audit .xlsx match exact server totals and audit fields @m2 @excel', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('exp');
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');

    const session = await createVotingSession(adminClient, {
      name: `Export ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      expect(
        (
          await scrutClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [
              { text: `Budget ${runId}`, majorityType: 'SIMPLE', options: ['Approve', 'Reject'] },
            ],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `NL-${runId}`,
                label: `ESN NL ${runId}`,
                weight: 12,
                holderUserId: PERSONAS.delegateNL.id,
              },
              {
                voterIdentifier: `IT-${runId}`,
                label: `ESN IT ${runId}`,
                weight: 8,
                holderUserId: PERSONAS.delegateIT.id,
              },
            ],
          })
        ).status,
      ).toBe(201);
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
            endsAt: futureIso(20),
            timezone: 'Europe/Brussels',
            sendOpenEmail: false,
          })
        ).status,
      ).toBe(200);

      const d = await scrutClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
      const b = d.body.ballots?.[0];
      const nlTicket = d.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateNL.id);

      await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: nlTicket?.id,
        idempotencyKey: `exp-${runId}`,
        choices: [{ ballotId: b?.id, optionId: b?.options[0]?.id }],
      });
      expect((await scrutClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      expect(
        (await scrutClient.post(`/api/v1/voting-sessions/${session.id}/publish-results`)).status,
      ).toBe(200);

      const resDl = await nlClient.downloadBinary(
        `/api/v1/voting-sessions/${session.id}/results/export`,
      );
      expect(resDl.status).toBe(200);
      const resWb = await parseXlsxBuffer(resDl.buffer);
      expect(JSON.stringify(resWb.sheets)).toContain(`Budget ${runId}`);
      expect(JSON.stringify(resWb.sheets)).toContain('12');

      const audDl = await scrutClient.downloadBinary(
        `/api/v1/voting-sessions/${session.id}/voters/export`,
      );
      expect(audDl.status).toBe(200);
      const audWb = await parseXlsxBuffer(audDl.buffer);
      expect(JSON.stringify(audWb.sheets)).toContain(`ESN NL ${runId}`);
      expect(JSON.stringify(audWb.sheets)).toContain(`ESN IT ${runId}`);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
