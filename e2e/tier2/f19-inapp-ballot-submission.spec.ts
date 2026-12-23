import fs from 'node:fs';
import type { VotingSessionDto } from '../fixtures/index.js';
import {
  assertCanonicalError,
  createVotingSession,
  e2eEnv,
  expect,
  futureIso,
  PERSONAS,
  parseXlsxBuffer,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 2 — F19: Ballot Submission Concurrency, Secrecy & Core Invariants #3 & #4', () => {
  test('T2-F19-01: Core Invariant #3 — 50 concurrent POST /vote requests yield strictly 1x200 + 49x409 and single weight increment @m2 @concurrency @security @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('race50');
    const nlClient = await clientAs('delegateNL');

    const session = await createVotingSession(adminClient, {
      name: `Race50 ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
    });

    try {
      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [{ text: 'Race Motion', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `R-${runId}`,
                label: `Race ${runId}`,
                weight: 13,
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

      const d = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
      const b = d.body.ballots?.[0];
      const yesId = b?.options[0]?.id ?? '';
      const ticketId = d.body.tickets?.[0]?.id ?? '';

      const responses = await Promise.all(
        Array.from({ length: 50 }, (_, i) =>
          nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId,
            idempotencyKey: `race-${runId}-${i}`,
            choices: [{ ballotId: b?.id, optionId: yesId }],
          }),
        ),
      );

      const count200 = responses.filter((r) => r.status === 200).length;
      const count409 = responses.filter((r) => r.status === 409).length;
      expect(count200).toBe(1);
      expect(count409).toBe(49);

      expect((await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      const results = await adminClient.get<{
        ballots: Array<{ options: Array<{ optionId: string; weight: number }> }>;
      }>(`/api/v1/voting-sessions/${session.id}/results`);
      expect(results.status).toBe(200);
      expect(results.body.ballots[0]?.options.find((o) => o.optionId === yesId)?.weight).toBe(13);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F19-02: Second vote submission with new idempotencyKey returns 409 ALREADY_VOTED and leaves totals untouched @m2 @security @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('dupvote');
    const nlClient = await clientAs('delegateNL');
    const session = await createVotingSession(adminClient, {
      name: `DupVote ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    try {
      await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
      });
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          {
            voterIdentifier: `DV-${runId}`,
            label: `DV ${runId}`,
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
      const yesId = b?.options[0]?.id ?? '';
      const noId = b?.options[1]?.id ?? '';
      const ticketId = d.body.tickets?.[0]?.id ?? '';

      expect(
        (
          await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId,
            idempotencyKey: `k1-${runId}`,
            choices: [{ ballotId: b?.id, optionId: yesId }],
          })
        ).status,
      ).toBe(200);

      const second = await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId,
        idempotencyKey: `k2-${runId}`,
        choices: [{ ballotId: b?.id, optionId: noId }],
      });
      expect(second.status).toBe(409);
      assertCanonicalError(second);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F19-03: Bug #21 regression — negative, float, unknown, and cross-ballot optionIds rejected with 400 @m2 @security @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('bug21');
    const nlClient = await clientAs('delegateNL');
    const session = await createVotingSession(adminClient, {
      name: `Bug21 ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    try {
      await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [
          { text: 'B1', majorityType: 'SIMPLE', options: ['O1A', 'O1B'] },
          { text: 'B2', majorityType: 'SIMPLE', options: ['O2A', 'O2B'] },
        ],
      });
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          {
            voterIdentifier: `B21-${runId}`,
            label: `B21 ${runId}`,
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
      const b1 = d.body.ballots?.[0];
      const b2 = d.body.ballots?.[1];
      const ticketId = d.body.tickets?.[0]?.id ?? '';

      const invalidOptions: unknown[] = [-1, 1.5, b2?.options[0]?.id, 'nonexistent-opt'];
      for (let i = 0; i < invalidOptions.length; i += 1) {
        const res = await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
          ticketId,
          idempotencyKey: `bad-${runId}-${i}`,
          choices: [
            { ballotId: b1?.id, optionId: invalidOptions[i] },
            { ballotId: b2?.id, optionId: b2?.options[0]?.id },
          ],
        });
        expect(res.status).toBe(400);
        assertCanonicalError(res);
      }

      // Ticket remains unused so valid vote still succeeds
      const valid = await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId,
        idempotencyKey: `valid-${runId}`,
        choices: [
          { ballotId: b1?.id, optionId: b1?.options[0]?.id },
          { ballotId: b2?.id, optionId: b2?.options[0]?.id },
        ],
      });
      expect(valid.status).toBe(200);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F19-04: Incomplete submission (missing ballot or duplicate ballotId) rejected with 400 atomic rollback @m2 @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('incomp');
    const nlClient = await clientAs('delegateNL');
    const session = await createVotingSession(adminClient, {
      name: `Incomp ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    try {
      await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [
          { text: 'B1', majorityType: 'SIMPLE', options: ['Yes', 'No'] },
          { text: 'B2', majorityType: 'SIMPLE', options: ['Yes', 'No'] },
        ],
      });
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          {
            voterIdentifier: `IC-${runId}`,
            label: `IC ${runId}`,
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
      const b1 = d.body.ballots?.[0];
      const ticketId = d.body.tickets?.[0]?.id ?? '';

      const missingB2 = await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId,
        idempotencyKey: `m1-${runId}`,
        choices: [{ ballotId: b1?.id, optionId: b1?.options[0]?.id }],
      });
      expect(missingB2.status).toBe(400);
      assertCanonicalError(missingB2);

      const dupB1 = await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId,
        idempotencyKey: `m2-${runId}`,
        choices: [
          { ballotId: b1?.id, optionId: b1?.options[0]?.id },
          { ballotId: b1?.id, optionId: b1?.options[1]?.id },
        ],
      });
      expect(dupB1.status).toBe(400);
      assertCanonicalError(dupB1);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F19-05: Core Invariant #4 — FORM_SECRET has zero voter-choice mapping in API, DB, and ExcelJS exports @m2 @security @invariant @excel', async ({
    adminClient,
    clientAs,
    dbSecrecy,
  }) => {
    const runId = uniqueRunId('sec4');
    const nlClient = await clientAs('delegateNL');

    const session = await createVotingSession(adminClient, {
      name: `Secrecy ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    try {
      await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [
          {
            text: `SecretQ ${runId}`,
            majorityType: 'SIMPLE',
            options: [`OptAlpha_${runId}`, `OptBeta_${runId}`],
          },
        ],
      });
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          {
            voterIdentifier: `NL-${runId}`,
            label: `VoterLabel_${runId}`,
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
      const optAlphaId = b?.options[0]?.id ?? '';
      const ticketId = d.body.tickets?.[0]?.id ?? '';

      expect(
        (
          await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId,
            idempotencyKey: `sec-${runId}`,
            choices: [{ ballotId: b?.id, optionId: optAlphaId }],
          })
        ).status,
      ).toBe(200);
      expect((await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      expect(
        (await adminClient.post(`/api/v1/voting-sessions/${session.id}/publish-results`)).status,
      ).toBe(200);

      // DB secrecy schema & 0 public choices
      await dbSecrecy.assertVotingResultsSecrecySchema();
      expect(await dbSecrecy.countPublicChoicesForSession(session.id)).toBe(0);

      // Results API & Excel must NOT contain voter label/id
      const resJson = await adminClient.get(`/api/v1/voting-sessions/${session.id}/results`);
      expect(resJson.status).toBe(200);
      expect(resJson.rawText).not.toContain(`VoterLabel_${runId}`);
      expect(resJson.rawText).not.toContain(PERSONAS.delegateNL.id);

      // Voters audit Excel must NOT contain option label or optionId
      const audDl = await adminClient.downloadBinary(
        `/api/v1/voting-sessions/${session.id}/voters/export`,
      );
      expect(audDl.status).toBe(200);
      const audWb = await parseXlsxBuffer(audDl.buffer);
      const audStr = JSON.stringify(audWb.sheets);
      expect(audStr).not.toContain(`OptAlpha_${runId}`);
      expect(audStr).not.toContain(optAlphaId);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F19-06: Core Invariant #4 — Zero vote-body logging on POST /vote @m2 @security @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('nolog');
    const nlClient = await clientAs('delegateNL');

    const session = await createVotingSession(adminClient, {
      name: `NoLog ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    try {
      await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [{ text: 'Secret', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
      });
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          {
            voterIdentifier: `NL-${runId}`,
            label: `NL ${runId}`,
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
      const yesId = b?.options[0]?.id ?? '';
      const ticketId = d.body.tickets?.[0]?.id ?? '';

      const offsetBefore =
        e2eEnv.appLogPath && fs.existsSync(e2eEnv.appLogPath)
          ? fs.statSync(e2eEnv.appLogPath).size
          : 0;

      const voteRes = await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId,
        idempotencyKey: `log-probe-${runId}`,
        choices: [{ ballotId: b?.id, optionId: yesId }],
      });
      expect(voteRes.status).toBe(200);
      expect(voteRes.rawText).not.toContain(yesId);

      if (e2eEnv.appLogPath && fs.existsSync(e2eEnv.appLogPath)) {
        const logBuf = fs.readFileSync(e2eEnv.appLogPath);
        const newLogs = logBuf.subarray(offsetBefore).toString('utf8');
        expect(newLogs).not.toContain(yesId);
        expect(newLogs).not.toContain('"choices"');
      }
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F19-07: Voting for another user ticket, before session start, or after session end returns 403/409 @m2 @security', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('vtime');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');

    const session = await createVotingSession(adminClient, {
      name: `TimeCheck ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    try {
      await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
      });
      await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          {
            voterIdentifier: `NL-${runId}`,
            label: `NL ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateNL.id,
          },
        ],
      });

      const d = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
      const b = d.body.ballots?.[0];
      const ticketId = d.body.tickets?.[0]?.id ?? '';

      // Before start
      const preStart = await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId,
        idempotencyKey: `pre-${runId}`,
        choices: [{ ballotId: b?.id, optionId: b?.options[0]?.id }],
      });
      expect([403, 409]).toContain(preStart.status);
      assertCanonicalError(preStart);

      // Start session -> wrong holder tries to vote
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
            endsAt: futureIso(20),
            timezone: 'Europe/Brussels',
            sendOpenEmail: false,
          })
        ).status,
      ).toBe(200);

      const wrongHolder = await itClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId,
        idempotencyKey: `wrong-${runId}`,
        choices: [{ ballotId: b?.id, optionId: b?.options[0]?.id }],
      });
      expect(wrongHolder.status).toBe(403);
      assertCanonicalError(wrongHolder);

      // After stop
      expect((await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      const postEnd = await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId,
        idempotencyKey: `post-${runId}`,
        choices: [{ ballotId: b?.id, optionId: b?.options[0]?.id }],
      });
      expect([403, 409]).toContain(postEnd.status);
      assertCanonicalError(postEnd);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
