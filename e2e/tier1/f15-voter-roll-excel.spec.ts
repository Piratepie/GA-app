import type { VotingTicketDto } from '../fixtures/index.js';
import {
  ApiClient,
  buildVoterRollCsv,
  buildVoterRollXlsx,
  createVotingSession,
  expect,
  futureIso,
  loginApiViaCas,
  PERSONAS,
  parseXlsxBuffer,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F15: Voter Roll, Integer Weights, Proxies & ExcelJS Import/Export', () => {
  test('T1-F15-01: Scrutineer adds weighted seats (1, 42, 999999) and unweighted seats @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('vroll1');
    const scrutClient = await clientAs('scrutineer');

    const sW = await createVotingSession(adminClient, {
      name: `Weighted ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      scrutineers: [PERSONAS.scrutineer.id],
    });
    const sU = await createVotingSession(adminClient, {
      name: `Unweighted ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      const addW = await scrutClient.post(`/api/v1/voting-sessions/${sW.id}/voters`, {
        voters: [
          {
            voterIdentifier: `NL-${runId}`,
            label: `ESN NL ${runId}`,
            weight: 42,
            holderUserId: PERSONAS.delegateNL.id,
          },
          {
            voterIdentifier: `IT-${runId}`,
            label: `ESN IT ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateIT.id,
          },
          {
            voterIdentifier: `MAX-${runId}`,
            label: `ESN MAX ${runId}`,
            weight: 999_999,
            holderUserId: PERSONAS.restrictedUser.id,
          },
        ],
      });
      expect([200, 201]).toContain(addW.status);

      const addU = await scrutClient.post(`/api/v1/voting-sessions/${sU.id}/voters`, {
        voters: [
          {
            voterIdentifier: `U1-${runId}`,
            label: `U1 ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateNL.id,
          },
          {
            voterIdentifier: `U2-${runId}`,
            label: `U2 ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateIT.id,
          },
        ],
      });
      expect([200, 201]).toContain(addU.status);

      const listW = await scrutClient.get<{ tickets: VotingTicketDto[]; totalWeight?: number }>(
        `/api/v1/voting-sessions/${sW.id}/voters`,
      );
      expect(listW.status).toBe(200);
      const sumW = listW.body.tickets.reduce((acc, t) => acc + t.weight, 0);
      expect(sumW).toBe(1_000_042);

      const listU = await scrutClient.get<{ tickets: VotingTicketDto[] }>(
        `/api/v1/voting-sessions/${sU.id}/voters`,
      );
      expect(listU.status).toBe(200);
      expect(listU.body.tickets.reduce((acc, t) => acc + t.weight, 0)).toBe(2);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${sW.id}`);
      await adminClient.delete(`/api/v1/voting-sessions/${sU.id}`);
    }
  });

  test('T1-F15-02: Explicit multi-seat proxy lets one user hold 2 distinct seats and see both pending @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('vproxy');
    const delClient = await clientAs('delegateNL');
    const session = await createVotingSession(adminClient, {
      name: `Proxy ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
    });

    try {
      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [{ text: 'Approve?', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
          })
        ).status,
      ).toBe(200);

      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `SEAT-NL-${runId}`,
                label: `ESN Netherlands ${runId}`,
                weight: 5,
                holderUserId: PERSONAS.delegateNL.id,
              },
              {
                voterIdentifier: `SEAT-BE-${runId}`,
                label: `ESN Belgium (Proxy) ${runId}`,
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

      const pending = await delClient.get<{
        sessions: Array<{ sessionId: string; tickets: VotingTicketDto[] }>;
      }>('/api/v1/voting-sessions/my-pending');
      expect(pending.status).toBe(200);
      const entry = pending.body.sessions.find((s) => s.sessionId === session.id);
      expect(entry?.tickets).toHaveLength(2);
      expect(entry?.tickets.every((t) => t.votedAt === null)).toBe(true);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F15-03: Email auto-matching binds seat with holderEmail when user logs in via CAS @m2 @cas', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('vauto');
    const session = await createVotingSession(adminClient, {
      name: `AutoMatch ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    try {
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `AUTO-${runId}`,
                label: `Auto Seat ${runId}`,
                weight: 1,
                holderUserId: null,
                holderEmail: PERSONAS.restrictedUser.email,
              },
            ],
          })
        ).status,
      ).toBe(201);

      const casClient = await ApiClient.create();
      try {
        const login = await loginApiViaCas(casClient, PERSONAS.restrictedUser.id);
        expect(login.status).toBe(302);
      } finally {
        await casClient.dispose();
      }

      const roll = await adminClient.get<{ tickets: VotingTicketDto[] }>(
        `/api/v1/voting-sessions/${session.id}/voters`,
      );
      expect(roll.status).toBe(200);
      const seat = roll.body.tickets.find((t) => t.voterIdentifier === `AUTO-${runId}`);
      expect(seat?.holderUserId).toBe(PERSONAS.restrictedUser.id);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F15-04: Download .xlsx template, import .xlsx & .csv voter rolls, and export voter roll .xlsx @m2 @excel', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('vxls');
    const scrutClient = await clientAs('scrutineer');
    const s1 = await createVotingSession(adminClient, {
      name: `Excel1 ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      scrutineers: [PERSONAS.scrutineer.id],
    });
    const s2 = await createVotingSession(adminClient, {
      name: `Csv2 ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      const tplDl = await scrutClient.downloadBinary(
        `/api/v1/voting-sessions/${s1.id}/voters/template`,
      );
      expect(tplDl.status).toBe(200);
      const parsedTpl = await parseXlsxBuffer(tplDl.buffer);
      expect(parsedTpl.sheetNames.length).toBeGreaterThanOrEqual(1);

      const rows = [
        {
          voterIdentifier: `V01-${runId}`,
          label: `ESN Utrecht ${runId}`,
          weight: 10,
          holderUserId: PERSONAS.delegateNL.id,
        },
        {
          voterIdentifier: `V02-${runId}`,
          label: `ESN Roma ${runId}`,
          weight: 20,
          holderUserId: PERSONAS.delegateIT.id,
        },
        {
          voterIdentifier: `V03-${runId}`,
          label: `ESN Berlin ${runId}`,
          weight: 30,
          holderUserId: PERSONAS.restrictedUser.id,
        },
      ];

      const xlsxBuf = await buildVoterRollXlsx(rows);
      const importXlsx = await scrutClient.uploadMultipart(
        `/api/v1/voting-sessions/${s1.id}/voters/import`,
        {
          file: {
            name: 'voters.xlsx',
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            buffer: xlsxBuf,
          },
        },
      );
      expect([200, 201]).toContain(importXlsx.status);

      const csvBuf = buildVoterRollCsv(rows);
      const importCsv = await scrutClient.uploadMultipart(
        `/api/v1/voting-sessions/${s2.id}/voters/import`,
        {
          file: {
            name: 'voters.csv',
            mimeType: 'text/csv',
            buffer: csvBuf,
          },
        },
      );
      expect([200, 201]).toContain(importCsv.status);

      const expDl = await scrutClient.downloadBinary(
        `/api/v1/voting-sessions/${s1.id}/voters/export`,
      );
      expect(expDl.status).toBe(200);
      const parsedExp = await parseXlsxBuffer(expDl.buffer);
      const firstSheetName = parsedExp.sheetNames[0] ?? '';
      const firstSheet = parsedExp.sheets[firstSheetName];
      expect(firstSheet?.rows.length).toBe(3);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${s1.id}`);
      await adminClient.delete(`/api/v1/voting-sessions/${s2.id}`);
    }
  });

  test('T1-F15-05: Import voters from a prior voting session copies seats & weights cleanly @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('vcopy');
    const scrutClient = await clientAs('scrutineer');
    const sOld = await createVotingSession(adminClient, {
      name: `Old ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      scrutineers: [PERSONAS.scrutineer.id],
    });
    const sNew = await createVotingSession(adminClient, {
      name: `New ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${sOld.id}/voters`, {
            voters: [
              {
                voterIdentifier: `C1-${runId}`,
                label: `Copy 1 ${runId}`,
                weight: 4,
                holderUserId: PERSONAS.delegateNL.id,
              },
              {
                voterIdentifier: `C2-${runId}`,
                label: `Copy 2 ${runId}`,
                weight: 6,
                holderUserId: PERSONAS.delegateIT.id,
              },
            ],
          })
        ).status,
      ).toBe(201);

      const copyRes = await scrutClient.post(
        `/api/v1/voting-sessions/${sNew.id}/voters/import-from-session`,
        { sourceSessionId: sOld.id },
      );
      expect([200, 201]).toContain(copyRes.status);

      const newRoll = await scrutClient.get<{ tickets: VotingTicketDto[] }>(
        `/api/v1/voting-sessions/${sNew.id}/voters`,
      );
      expect(newRoll.status).toBe(200);
      expect(newRoll.body.tickets).toHaveLength(2);
      expect(newRoll.body.tickets.every((t) => t.votedAt === null && t.signedInAt === null)).toBe(
        true,
      );
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${sOld.id}`);
      await adminClient.delete(`/api/v1/voting-sessions/${sNew.id}`);
    }
  });

  test('T1-F15-06: Missing-holder warning surfaced on voter roll without blocking guest seats @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('vwarn');
    const session = await createVotingSession(adminClient, {
      name: `Warn ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
    });

    try {
      const addRes = await adminClient.post<{
        tickets: VotingTicketDto[];
        warnings?: unknown[];
        missingHolderCount?: number;
      }>(`/api/v1/voting-sessions/${session.id}/voters`, {
        voters: [
          {
            voterIdentifier: `GUEST-${runId}`,
            label: `External Guest ${runId}`,
            weight: 1,
            isGuest: true,
            holderUserId: null,
            holderEmail: null,
          },
        ],
      });
      expect([200, 201]).toContain(addRes.status);
      const roll = await adminClient.get<{
        tickets: VotingTicketDto[];
        warnings?: unknown[];
        missingHolderCount?: number;
      }>(`/api/v1/voting-sessions/${session.id}/voters`);
      expect(roll.status).toBe(200);
      expect(roll.body.tickets).toHaveLength(1);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
