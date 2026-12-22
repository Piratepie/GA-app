import type { VotingTicketDto } from '../fixtures/index.js';
import {
  assertCanonicalError,
  buildVoterRollCsv,
  createVotingSession,
  expect,
  futureIso,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 2 — F15: Voter Roll & Excel Boundary, Negative & Bug #11', () => {
  test('T2-F15-01: Weight bounds validation rejects 0, -5, 1000000, and 1.5 with 400 @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('wbnd');
    const session = await createVotingSession(adminClient, {
      name: `WBounds ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
    });

    try {
      for (const badWeight of [0, -5, 1_000_000, 1.5]) {
        const res = await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
          voters: [
            {
              voterIdentifier: `W-${String(badWeight)}-${runId}`,
              label: `Seat ${String(badWeight)} ${runId}`,
              weight: badWeight,
              holderUserId: PERSONAS.delegateNL.id,
            },
          ],
        });
        expect(res.status).toBe(400);
        assertCanonicalError(res);
      }
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F15-02: Duplicate voterIdentifier or case-insensitive duplicate label rejected with 400/409 @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('vdup');
    const session = await createVotingSession(adminClient, {
      name: `DupRoll ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
    });

    try {
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              { voterIdentifier: `NL-01-${runId}`, label: `ESN Netherlands ${runId}`, weight: 1 },
            ],
          })
        ).status,
      ).toBe(201);

      const dupId = await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [{ voterIdentifier: `NL-01-${runId}`, label: `ESN Other ${runId}`, weight: 1 }],
      });
      expect([400, 409]).toContain(dupId.status);
      assertCanonicalError(dupId);

      const dupLabel = await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          { voterIdentifier: `NL-02-${runId}`, label: `esn netherlands ${runId}`, weight: 1 },
        ],
      });
      expect([400, 409]).toContain(dupLabel.status);
      assertCanonicalError(dupLabel);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F15-03: Malformed .xlsx and partially invalid .csv import roll back atomically with 400 @m2 @excel', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('vbadxls');
    const session = await createVotingSession(adminClient, {
      name: `BadImport ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
    });

    try {
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [{ voterIdentifier: `KEEP-${runId}`, label: `Keep ${runId}`, weight: 5 }],
          })
        ).status,
      ).toBe(201);

      const corrupt = await adminClient.uploadMultipart(
        `/api/v1/voting-sessions/${session.id}/voters/import`,
        {
          file: {
            name: 'corrupt.xlsx',
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            buffer: Buffer.from('not-a-valid-xlsx-binary', 'utf8'),
          },
        },
      );
      expect(corrupt.status).toBe(400);
      assertCanonicalError(corrupt);

      const badCsv = buildVoterRollCsv([
        { voterIdentifier: `OK-${runId}`, label: `OK ${runId}`, weight: 3 },
        { voterIdentifier: `BAD-${runId}`, label: `BAD ${runId}`, weight: -10 },
      ]);
      const csvRes = await adminClient.uploadMultipart(
        `/api/v1/voting-sessions/${session.id}/voters/import`,
        {
          file: { name: 'bad.csv', mimeType: 'text/csv', buffer: badCsv },
        },
      );
      expect(csvRes.status).toBe(400);
      assertCanonicalError(csvRes);

      const roll = await adminClient.get<{ tickets: VotingTicketDto[] }>(
        `/api/v1/voting-sessions/${session.id}/voters`,
      );
      expect(roll.body.tickets).toHaveLength(1);
      expect(roll.body.tickets[0]?.voterIdentifier).toBe(`KEEP-${runId}`);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F15-04: Adding or removing voters AFTER session starts is rejected with 409 @m2 @security', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('vstartlock');
    const session = await createVotingSession(adminClient, {
      name: `RollLock ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    try {
      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
          })
        ).status,
      ).toBe(200);
      const addRes = await adminClient.post<{ tickets: VotingTicketDto[] }>(
        `/api/v1/voting-sessions/${session.id}/voters`,
        {
          voters: [
            {
              voterIdentifier: `S1-${runId}`,
              label: `S1 ${runId}`,
              weight: 1,
              holderUserId: PERSONAS.delegateNL.id,
            },
          ],
        },
      );
      expect(addRes.status).toBe(201);
      const ticketId = addRes.body.tickets[0]?.id ?? '';

      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
            endsAt: futureIso(20),
            timezone: 'Europe/Brussels',
            sendOpenEmail: false,
          })
        ).status,
      ).toBe(200);

      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [{ voterIdentifier: `S2-${runId}`, label: `S2 ${runId}`, weight: 1 }],
          })
        ).status,
      ).toBe(409);
      expect(
        (await adminClient.delete(`/api/v1/voting-sessions/${session.id}/voters/${ticketId}`))
          .status,
      ).toBe(409);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F15-05: Bug #11 regression — session accepts 1,050 voters (> 1,000 DynamoDB cap) via CSV import @m2 @excel @bug-fix', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('v1050');
    const session = await createVotingSession(adminClient, {
      name: `Large1050 ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
    });

    try {
      const rows = Array.from({ length: 1_050 }, (_, i) => ({
        voterIdentifier: `V${String(i + 1).padStart(4, '0')}-${runId}`,
        label: `Section ${i + 1} ${runId}`,
        weight: 1,
      }));
      const csvBuf = buildVoterRollCsv(rows);
      const res = await adminClient.uploadMultipart<{ count?: number }>(
        `/api/v1/voting-sessions/${session.id}/voters/import`,
        {
          file: { name: '1050-voters.csv', mimeType: 'text/csv', buffer: csvBuf },
        },
      );
      expect([200, 201]).toContain(res.status);

      const roll = await adminClient.get<{ tickets: VotingTicketDto[] }>(
        `/api/v1/voting-sessions/${session.id}/voters`,
      );
      expect(roll.status).toBe(200);
      expect(roll.body.tickets).toHaveLength(1_050);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F15-06: Unweighted session rejects or coerces weight != 1 so weight 50 is never persisted @m2 @security', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('vunw');
    const session = await createVotingSession(adminClient, {
      name: `UnwGuard ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
    });

    try {
      const res = await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [{ voterIdentifier: `U-${runId}`, label: `U ${runId}`, weight: 50 }],
      });
      if (res.status === 400) {
        assertCanonicalError(res);
      } else {
        expect([200, 201]).toContain(res.status);
        const roll = await adminClient.get<{ tickets: VotingTicketDto[] }>(
          `/api/v1/voting-sessions/${session.id}/voters`,
        );
        expect(roll.body.tickets[0]?.weight).toBe(1);
      }
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
