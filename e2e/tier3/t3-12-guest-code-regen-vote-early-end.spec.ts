import type { VotingSessionDto } from '../fixtures/index.js';
import {
  createVotingSession,
  deleteVotingSession,
  expect,
  futureIso,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 3 — T3-12: Guest Code Regen × Old Code Invalidation × Guest Vote × Early End', () => {
  test('T3-12: Regenerating guest code invalidates C1, guest votes via C2, reuse & regen blocked, early end triggers @m2 @invariant', async ({
    adminClient,
    anonClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('t312');
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');

    const session = await createVotingSession(adminClient, {
      name: `T312 ${runId}`,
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
            voterIdentifier: `NL-${runId}`,
            label: `NL ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateNL.id,
          },
          { voterIdentifier: `G-${runId}`, label: `Guest ${runId}`, weight: 1, isGuest: true },
        ],
      });
      await scrutClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
        endsAt: futureIso(20),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      });

      const d = await scrutClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
      const b = d.body.ballots?.[0];
      const nlSeat = d.body.tickets?.find((t) => !t.isGuest)?.id ?? '';
      const guestSeat = d.body.tickets?.find((t) => t.isGuest)?.id ?? '';

      const c1Res = await scrutClient.post<{ code: string }>(
        `/api/v1/voting-sessions/${session.id}/tickets/${guestSeat}/guest-code`,
        { sendEmail: false },
      );
      expect([200, 201]).toContain(c1Res.status);
      expect(c1Res.body.code.length).toBeGreaterThanOrEqual(22);

      const roll = await scrutClient.get(`/api/v1/voting-sessions/${session.id}/voters`);
      expect(roll.rawText).not.toContain(c1Res.body.code);

      const c2Res = await scrutClient.post<{ code: string }>(
        `/api/v1/voting-sessions/${session.id}/tickets/${guestSeat}/guest-code`,
        { sendEmail: false },
      );
      expect(c2Res.body.code).not.toBe(c1Res.body.code);

      expect([401, 404]).toContain(
        (
          await anonClient.get(
            `/api/v1/vote/guest/${session.id}?code=${encodeURIComponent(c1Res.body.code)}`,
          )
        ).status,
      );

      expect(
        (
          await anonClient.post(`/api/v1/vote/guest/${session.id}`, {
            code: c2Res.body.code,
            idempotencyKey: `g2-${runId}`,
            choices: [{ ballotId: b?.id, optionId: b?.options[0]?.id }],
          })
        ).status,
      ).toBe(200);

      expect(
        (
          await anonClient.post(`/api/v1/vote/guest/${session.id}`, {
            code: c2Res.body.code,
            idempotencyKey: `g2-reuse-${runId}`,
            choices: [{ ballotId: b?.id, optionId: b?.options[0]?.id }],
          })
        ).status,
      ).toBe(409);

      expect(
        (
          await scrutClient.post(
            `/api/v1/voting-sessions/${session.id}/tickets/${guestSeat}/guest-code`,
            { sendEmail: false },
          )
        ).status,
      ).toBe(409);

      expect(
        (
          await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
            ticketId: nlSeat,
            idempotencyKey: `nl-${runId}`,
            choices: [{ ballotId: b?.id, optionId: b?.options[0]?.id }],
          })
        ).status,
      ).toBe(200);

      expect(
        (await scrutClient.post(`/api/v1/voting-sessions/${session.id}/check-early-end`)).status,
      ).toBe(200);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });
});
