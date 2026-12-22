import type { VotingSessionDto } from '../fixtures/index.js';
import {
  createVotingSession,
  expect,
  futureIso,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

interface BallotResultDto {
  ballotId: string;
  abstainWeight: number;
  options: Array<{ optionId: string; label: string; weight: number; voters?: string[] }>;
}

interface SessionResultsDto {
  castWeight: number;
  absentWeight: number;
  ballots: BallotResultDto[];
}

test.describe('Tier 1 — F19: Atomic, Secret, Idempotent In-App Ballot Submission', () => {
  test('T1-F19-01: Delegate casts weighted FORM_SECRET ballot with Abstain and receives receipt with zero echoed choices @m2 @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('sub1');
    const nlClient = await clientAs('delegateNL');

    const session = await createVotingSession(adminClient, {
      name: `SecretSub ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
    });

    try {
      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [
              { text: 'B1', majorityType: 'SIMPLE', options: ['Yes', 'No'] },
              { text: 'B2', majorityType: 'RELATIVE', options: ['Cand A', 'Cand B'] },
            ],
          })
        ).status,
      ).toBe(200);

      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `NL-${runId}`,
                label: `ESN NL ${runId}`,
                weight: 7,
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

      const detail = await adminClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      const b1 = detail.body.ballots?.[0];
      const b2 = detail.body.ballots?.[1];
      const yesOpt = b1?.options[0]?.id ?? '';
      const ticketId = detail.body.tickets?.[0]?.id ?? '';

      const voteRes = await nlClient.post<{ recorded: boolean; votedAt: string }>(
        `/api/v1/voting-sessions/${session.id}/vote`,
        {
          ticketId,
          idempotencyKey: `k-f19-01-${runId}`,
          choices: [
            { ballotId: b1?.id, optionId: yesOpt },
            { ballotId: b2?.id, optionId: null },
          ],
        },
      );
      expect(voteRes.status).toBe(200);
      expect(voteRes.body.recorded).toBe(true);
      expect(voteRes.body.votedAt).toBeTruthy();
      expect(voteRes.rawText).not.toContain(yesOpt);
      expect(voteRes.rawText).not.toContain('choices');

      expect((await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      const results = await adminClient.get<SessionResultsDto>(
        `/api/v1/voting-sessions/${session.id}/results`,
      );
      expect(results.status).toBe(200);
      const b1Res = results.body.ballots.find((b) => b.ballotId === b1?.id);
      const b2Res = results.body.ballots.find((b) => b.ballotId === b2?.id);
      expect(b1Res?.options.find((o) => o.optionId === yesOpt)?.weight).toBe(7);
      expect(b2Res?.abstainWeight).toBe(7);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F19-02: Core Invariant #3 — Idempotency retry returns 200 with zero double-counting @m2 @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('idem');
    const nlClient = await clientAs('delegateNL');
    const session = await createVotingSession(adminClient, {
      name: `Idem ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
    });

    try {
      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [{ text: 'B1', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `NL-${runId}`,
                label: `NL ${runId}`,
                weight: 10,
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

      const detail = await adminClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      const b1 = detail.body.ballots?.[0];
      const yesOpt = b1?.options[0]?.id ?? '';
      const ticketId = detail.body.tickets?.[0]?.id ?? '';
      const key = `idem-retry-${runId}`;

      const first = await nlClient.post<{ recorded: boolean; votedAt: string }>(
        `/api/v1/voting-sessions/${session.id}/vote`,
        { ticketId, idempotencyKey: key, choices: [{ ballotId: b1?.id, optionId: yesOpt }] },
      );
      expect(first.status).toBe(200);

      for (let i = 0; i < 3; i += 1) {
        const retry = await nlClient.post<{ recorded: boolean; votedAt: string }>(
          `/api/v1/voting-sessions/${session.id}/vote`,
          { ticketId, idempotencyKey: key, choices: [{ ballotId: b1?.id, optionId: yesOpt }] },
        );
        expect(retry.status).toBe(200);
        expect(retry.body.recorded).toBe(true);
        expect(retry.body.votedAt).toBe(first.body.votedAt);
      }

      expect((await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      const results = await adminClient.get<SessionResultsDto>(
        `/api/v1/voting-sessions/${session.id}/results`,
      );
      expect(results.status).toBe(200);
      expect(results.body.ballots[0]?.options.find((o) => o.optionId === yesOpt)?.weight).toBe(10);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F19-03: FORM_PUBLIC submission records running totals and per-option voter breakdown @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('pubv');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');

    const session = await createVotingSession(adminClient, {
      name: `Public ${runId}`,
      type: 'FORM_PUBLIC',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
    });

    try {
      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [{ text: 'Open Vote', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `NL-${runId}`,
                label: `ESN Leiden ${runId}`,
                weight: 4,
                holderUserId: PERSONAS.delegateNL.id,
              },
              {
                voterIdentifier: `IT-${runId}`,
                label: `ESN Roma ${runId}`,
                weight: 6,
                holderUserId: PERSONAS.delegateIT.id,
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

      const detail = await adminClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      const b1 = detail.body.ballots?.[0];
      const yesOpt = b1?.options[0]?.id ?? '';
      const noOpt = b1?.options[1]?.id ?? '';
      const nlTicket = detail.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateNL.id);
      const itTicket = detail.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateIT.id);

      expect(
        (
          await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: nlTicket?.id,
            idempotencyKey: `pub-nl-${runId}`,
            choices: [{ ballotId: b1?.id, optionId: yesOpt }],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await itClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: itTicket?.id,
            idempotencyKey: `pub-it-${runId}`,
            choices: [{ ballotId: b1?.id, optionId: noOpt }],
          })
        ).status,
      ).toBe(200);

      expect((await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      const res = await adminClient.get<SessionResultsDto>(
        `/api/v1/voting-sessions/${session.id}/results`,
      );
      expect(res.status).toBe(200);
      const yesRow = res.body.ballots[0]?.options.find((o) => o.optionId === yesOpt);
      const noRow = res.body.ballots[0]?.options.find((o) => o.optionId === noOpt);
      expect(yesRow?.weight).toBe(4);
      expect(yesRow?.voters).toContain(`ESN Leiden ${runId}`);
      expect(noRow?.weight).toBe(6);
      expect(noRow?.voters).toContain(`ESN Roma ${runId}`);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F19-04: Multi-seat proxy delegate casts two independent ballots with different choices @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('pvote');
    const nlClient = await clientAs('delegateNL');

    const session = await createVotingSession(adminClient, {
      name: `ProxyVote ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
    });

    try {
      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [{ text: 'Motion', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `S1-${runId}`,
                label: `Own ${runId}`,
                weight: 5,
                holderUserId: PERSONAS.delegateNL.id,
              },
              {
                voterIdentifier: `S2-${runId}`,
                label: `Proxy ${runId}`,
                weight: 3,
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

      const detail = await adminClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      const b1 = detail.body.ballots?.[0];
      const yesOpt = b1?.options[0]?.id ?? '';
      const noOpt = b1?.options[1]?.id ?? '';
      const t1 = detail.body.tickets?.find((t) => t.voterIdentifier === `S1-${runId}`);
      const t2 = detail.body.tickets?.find((t) => t.voterIdentifier === `S2-${runId}`);

      expect(
        (
          await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: t1?.id,
            idempotencyKey: `t1-${runId}`,
            choices: [{ ballotId: b1?.id, optionId: yesOpt }],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: t2?.id,
            idempotencyKey: `t2-${runId}`,
            choices: [{ ballotId: b1?.id, optionId: noOpt }],
          })
        ).status,
      ).toBe(200);

      expect((await adminClient.post(`/api/v1/voting-sessions/${session.id}/stop`)).status).toBe(
        200,
      );
      const results = await adminClient.get<SessionResultsDto>(
        `/api/v1/voting-sessions/${session.id}/results`,
      );
      expect(results.status).toBe(200);
      expect(results.body.castWeight).toBe(8);
      expect(results.body.absentWeight).toBe(0);
      expect(results.body.ballots[0]?.options.find((o) => o.optionId === yesOpt)?.weight).toBe(5);
      expect(results.body.ballots[0]?.options.find((o) => o.optionId === noOpt)?.weight).toBe(3);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F19-05: Banned user holding a statutory voting seat can still vote @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('banv');
    const bannedClient = await clientAs('bannedUser');
    const session = await createVotingSession(adminClient, {
      name: `BannedSeat ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    try {
      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [{ text: 'Statutory Vote', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `BAN-${runId}`,
                label: `ESN Madrid ${runId}`,
                weight: 1,
                holderUserId: PERSONAS.bannedUser.id,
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

      const detail = await adminClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      const b1 = detail.body.ballots?.[0];
      const ticketId = detail.body.tickets?.[0]?.id ?? '';

      const voteRes = await bannedClient.post<{ recorded: boolean }>(
        `/api/v1/voting-sessions/${session.id}/vote`,
        {
          ticketId,
          idempotencyKey: `ban-${runId}`,
          choices: [{ ballotId: b1?.id, optionId: b1?.options[0]?.id }],
        },
      );
      expect(voteRes.status).toBe(200);
      expect(voteRes.body.recorded).toBe(true);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
