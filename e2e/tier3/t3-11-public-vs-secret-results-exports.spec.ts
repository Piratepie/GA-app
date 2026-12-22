import type { VotingSessionDto } from '../fixtures/index.js';
import {
  createVotingSession,
  expect,
  futureIso,
  PERSONAS,
  parseXlsxBuffer,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 3 — T3-11: FORM_PUBLIC vs FORM_SECRET Side-by-Side × DB Secrecy × ExcelJS Exports', () => {
  test('T3-11: Side-by-side public breakdown vs secret zero-leakage verified across API, ExcelJS, and DB schema @m2 @excel @invariant', async ({
    adminClient,
    clientAs,
    dbSecrecy,
  }) => {
    const runId = uniqueRunId('t311');
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');
    const deClient = await clientAs('restrictedUser');

    const pub = await createVotingSession(adminClient, {
      name: `PUB ${runId}`,
      type: 'FORM_PUBLIC',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
      scrutineers: [PERSONAS.scrutineer.id],
    });
    const sec = await createVotingSession(adminClient, {
      name: `SEC ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
      publishedSince: new Date().toISOString(),
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      for (const s of [pub, sec]) {
        await scrutClient.put(`/api/v1/voting-sessions/${s.id}/ballots`, {
          ballots: [
            { text: `Motion ${runId}`, majorityType: 'SIMPLE', options: ['For', 'Against'] },
          ],
        });
        await scrutClient.post(`/api/v1/voting-sessions/${s.id}/voters`, {
          voters: [
            {
              voterIdentifier: `NL-${s.id}`,
              label: `ESN NL ${runId}`,
              weight: 3,
              holderUserId: PERSONAS.delegateNL.id,
            },
            {
              voterIdentifier: `IT-${s.id}`,
              label: `ESN IT ${runId}`,
              weight: 5,
              holderUserId: PERSONAS.delegateIT.id,
            },
            {
              voterIdentifier: `DE-${s.id}`,
              label: `ESN DE ${runId}`,
              weight: 2,
              holderUserId: PERSONAS.restrictedUser.id,
            },
          ],
        });
        await scrutClient.post(`/api/v1/voting-sessions/${s.id}/start`, {
          endsAt: futureIso(20),
          timezone: 'Europe/Brussels',
          sendOpenEmail: false,
        });

        const d = await scrutClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${s.id}`);
        const b = d.body.ballots?.[0];
        const forId = b?.options[0]?.id ?? '';
        const agId = b?.options[1]?.id ?? '';
        const nlT = d.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateNL.id)?.id;
        const itT = d.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateIT.id)?.id;
        const deT = d.body.tickets?.find((t) => t.holderUserId === PERSONAS.restrictedUser.id)?.id;

        await nlClient.post(`/api/v1/voting-sessions/${s.id}/vote`, {
          ticketId: nlT,
          idempotencyKey: `nl-${s.id}`,
          choices: [{ ballotId: b?.id, optionId: forId }],
        });
        await itClient.post(`/api/v1/voting-sessions/${s.id}/vote`, {
          ticketId: itT,
          idempotencyKey: `it-${s.id}`,
          choices: [{ ballotId: b?.id, optionId: forId }],
        });
        await deClient.post(`/api/v1/voting-sessions/${s.id}/vote`, {
          ticketId: deT,
          idempotencyKey: `de-${s.id}`,
          choices: [{ ballotId: b?.id, optionId: agId }],
        });

        await scrutClient.post(`/api/v1/voting-sessions/${s.id}/stop`);
        expect((await nlClient.get(`/api/v1/voting-sessions/${s.id}/results`)).status).toBe(403);
        await scrutClient.post(`/api/v1/voting-sessions/${s.id}/publish-results`);
      }

      const pubRes = await nlClient.get(`/api/v1/voting-sessions/${pub.id}/results`);
      expect(pubRes.status).toBe(200);
      expect(pubRes.rawText).toContain(`ESN NL ${runId}`);
      expect(pubRes.rawText).toContain(`ESN IT ${runId}`);

      const secRes = await nlClient.get(`/api/v1/voting-sessions/${sec.id}/results`);
      expect(secRes.status).toBe(200);
      expect(secRes.rawText).not.toContain(`ESN NL ${runId}`);
      expect(secRes.rawText).not.toContain(`ESN IT ${runId}`);

      const secXlsx = await scrutClient.downloadBinary(
        `/api/v1/voting-sessions/${sec.id}/results/export`,
      );
      expect(secXlsx.status).toBe(200);
      const wb = await parseXlsxBuffer(secXlsx.buffer);
      expect(JSON.stringify(wb.sheets)).toContain('8');
      expect(JSON.stringify(wb.sheets)).not.toContain(`ESN NL ${runId}`);

      await dbSecrecy.assertVotingResultsSecrecySchema();
      expect(await dbSecrecy.countPublicChoicesForSession(pub.id)).toBe(3);
      expect(await dbSecrecy.countPublicChoicesForSession(sec.id)).toBe(0);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${pub.id}`);
      await adminClient.delete(`/api/v1/voting-sessions/${sec.id}`);
    }
  });
});
