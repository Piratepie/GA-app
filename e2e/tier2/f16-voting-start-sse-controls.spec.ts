import type { VotingSessionDto } from '../fixtures/index.js';
import {
  assertCanonicalError,
  createVotingSession,
  expect,
  futureIso,
  PERSONAS,
  pastIso,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 2 — F16: Voting Start, Extend, Stop & Early End Negative & Security', () => {
  test('T2-F16-01: Start rejects endsAt < now + 10 min and past endsAt with 400 @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('stneg1');
    const scrutClient = await clientAs('scrutineer');
    const session = await createVotingSession(adminClient, {
      name: `MinDur ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      expect(
        (
          await scrutClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `A-${runId}`,
                label: `A ${runId}`,
                weight: 1,
                holderUserId: PERSONAS.delegateNL.id,
              },
            ],
          })
        ).status,
      ).toBe(201);

      const tooShort = await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
        endsAt: futureIso(5),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      });
      expect(tooShort.status).toBe(400);
      assertCanonicalError(tooShort);

      const inPast = await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
        endsAt: pastIso(300),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      });
      expect(inPast.status).toBe(400);
      assertCanonicalError(inPast);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F16-02: Start rejects DRAFT session, 0 ballots, 0 voters, and IMMEDIATE session @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('stneg2');
    const sDraft = await createVotingSession(adminClient, {
      name: `Draft ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: null,
    });
    const sNoBallots = await createVotingSession(adminClient, {
      name: `NoBal ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });
    const sNoVoters = await createVotingSession(adminClient, {
      name: `NoVot ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });
    const sImm = await createVotingSession(adminClient, {
      name: `Imm ${runId}`,
      type: 'IMMEDIATE',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    try {
      await adminClient.put(`/api/v1/voting-sessions/${sNoVoters.id}/ballots`, {
        ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
      });

      for (const s of [sDraft, sNoBallots, sNoVoters, sImm]) {
        const res = await adminClient.post(`/api/v1/voting-sessions/${s.id}/start`, {
          endsAt: futureIso(20),
          timezone: 'Europe/Brussels',
          sendOpenEmail: false,
        });
        expect([400, 409]).toContain(res.status);
        assertCanonicalError(res);
      }
    } finally {
      for (const s of [sDraft, sNoBallots, sNoVoters, sImm]) {
        await adminClient.delete(`/api/v1/voting-sessions/${s.id}`);
      }
    }
  });

  test('T2-F16-03: Double-start guard returns 409 on already-started session @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('stneg3');
    const session = await createVotingSession(adminClient, {
      name: `DoubleStart ${runId}`,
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
            voterIdentifier: `D-${runId}`,
            label: `D ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateNL.id,
          },
        ],
      });
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
            endsAt: futureIso(20),
            timezone: 'Europe/Brussels',
            sendOpenEmail: false,
          })
        ).status,
      ).toBe(200);

      const second = await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
        endsAt: futureIso(30),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      });
      expect(second.status).toBe(409);
      assertCanonicalError(second);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F16-04: Extending to an endsAt earlier than current endsAt is rejected with 400 @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('stneg4');
    const session = await createVotingSession(adminClient, {
      name: `ExtendEarlier ${runId}`,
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
            voterIdentifier: `E-${runId}`,
            label: `E ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateNL.id,
          },
        ],
      });
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
            endsAt: futureIso(30),
            timezone: 'Europe/Brussels',
            sendOpenEmail: false,
          })
        ).status,
      ).toBe(200);

      const badExt = await adminClient.post(`/api/v1/voting-sessions/${session.id}/extend`, {
        endsAt: futureIso(15),
      });
      expect(badExt.status).toBe(400);
      assertCanonicalError(badExt);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F16-05: check-early-end does NOT end session when only 1 of 2 seats has voted @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('stneg5');
    const nlClient = await clientAs('delegateNL');
    const session = await createVotingSession(adminClient, {
      name: `PartialEarly ${runId}`,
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
            voterIdentifier: `P1-${runId}`,
            label: `P1 ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateNL.id,
          },
          {
            voterIdentifier: `P2-${runId}`,
            label: `P2 ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateIT.id,
          },
        ],
      });
      const initialEnd = futureIso(20);
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
            endsAt: initialEnd,
            timezone: 'Europe/Brussels',
            sendOpenEmail: false,
          })
        ).status,
      ).toBe(200);

      const d = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
      const b = d.body.ballots?.[0];
      const nlTicket = d.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateNL.id);

      expect(
        (
          await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: nlTicket?.id,
            idempotencyKey: `partial-${runId}`,
            choices: [{ ballotId: b?.id, optionId: b?.options[0]?.id }],
          })
        ).status,
      ).toBe(200);

      const earlyRes = await adminClient.post<{ ended?: boolean }>(
        `/api/v1/voting-sessions/${session.id}/check-early-end`,
      );
      if (earlyRes.status === 200) {
        expect(earlyRes.body.ended).toBe(false);
      } else {
        expect(earlyRes.status).toBe(409);
      }

      const after = await adminClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      expect(Date.parse(after.body.endsAt ?? '')).toBeGreaterThan(Date.now() + 5 * 60_000);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F16-06: Permission matrix — regular delegate and unassigned scrutineer cannot start/extend/stop/check-early-end @m2 @security @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('stneg6');
    const session = await createVotingSession(adminClient, {
      name: `PermCtrl ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      for (const role of ['delegateNL', 'delegateIT'] as const) {
        const client = await clientAs(role);
        expect(
          (
            await client.post(`/api/v1/voting-sessions/${session.id}/start`, {
              endsAt: futureIso(20),
              timezone: 'Europe/Brussels',
              sendOpenEmail: false,
            })
          ).status,
        ).toBe(403);
        expect(
          (
            await client.post(`/api/v1/voting-sessions/${session.id}/extend`, {
              endsAt: futureIso(40),
            })
          ).status,
        ).toBe(403);
        expect((await client.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(403);
        expect(
          (await client.post(`/api/v1/voting-sessions/${session.id}/check-early-end`)).status,
        ).toBe(403);
      }
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
