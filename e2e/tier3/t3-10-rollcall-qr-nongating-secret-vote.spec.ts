import type { VotingSessionDto } from '../fixtures/index.js';
import {
  createVotingSession,
  deleteVotingSession,
  expect,
  futureIso,
  openInRoom,
  PERSONAS,
  readCheckInCode,
  SseClient,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 3 — T3-10: Roll Call Rotating-QR Non-Gating × Active FORM_SECRET Vote', () => {
  test('T3-10: Checked-in delegate streams SSE, invalid QR fails, and absent delegate still votes in FORM_SECRET @m2 @sse', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('t310');
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');

    const rc = await createVotingSession(adminClient, {
      name: `T310RC ${runId}`,
      type: 'ROLL_CALL',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });
    const vote = await createVotingSession(adminClient, {
      name: `T310Vote ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    await adminClient.post(`/api/v1/seat-lists/${rc.id}/seats`, {
      voters: [
        {
          voterIdentifier: `NL-${runId}`,
          label: `NL ${runId}`,
          weight: 1,
          holderUserId: PERSONAS.delegateNL.id,
        },
        {
          voterIdentifier: `IT-${runId}`,
          label: `IT ${runId}`,
          weight: 1,
          holderUserId: PERSONAS.delegateIT.id,
        },
      ],
    });
    await openInRoom(adminClient, rc.id);
    await adminClient.put(`/api/v1/voting-sessions/${vote.id}/ballots`, {
      ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
    });
    await adminClient.post(`/api/v1/seat-lists/${vote.id}/seats`, {
      voters: [
        {
          voterIdentifier: `NL-${runId}`,
          label: `NL ${runId}`,
          weight: 1,
          holderUserId: PERSONAS.delegateNL.id,
        },
        {
          voterIdentifier: `IT-${runId}`,
          label: `IT ${runId}`,
          weight: 1,
          holderUserId: PERSONAS.delegateIT.id,
        },
      ],
    });
    await adminClient.post(`/api/v1/voting-sessions/${vote.id}/start`, {
      endsAt: futureIso(20),
      timezone: 'Europe/Brussels',
      sendOpenEmail: false,
    });

    const sse = await SseClient.open(
      `/api/v1/sse/voting-sessions/${rc.id}`,
      await scrutClient.extractCookieHeader(),
    );
    try {
      await sse.waitForEvent((f) => f.event === 'connected', 5_000);
      const code = await readCheckInCode(adminClient, rc.id);

      await sse.measureLatency(
        async () => {
          expect(
            (await nlClient.post(`/api/v1/voting-sessions/${rc.id}/roll-call/check-in`, code))
              .status,
          ).toBe(200);
        },
        (f) => f.rawData.includes(PERSONAS.delegateNL.id) || f.rawData.includes('present'),
        1_000,
      );

      expect([400, 401]).toContain(
        (
          await nlClient.post(`/api/v1/voting-sessions/${rc.id}/roll-call/check-in`, {
            token: 'invalid-hmac-token',
            number: '1234',
          })
        ).status,
      );

      // The vote has no event, so no roll call decides who can vote in it
      const d = await scrutClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${vote.id}`);
      const itSeat = d.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateIT.id);
      const voteRes = await itClient.post<{ recorded: boolean }>(
        `/api/v1/voting-sessions/${vote.id}/vote`,
        {
          ticketId: itSeat?.id,
          idempotencyKey: `t310-${runId}`,
          choices: [
            { ballotId: d.body.ballots?.[0]?.id, optionId: d.body.ballots?.[0]?.options[0]?.id },
          ],
        },
      );
      expect(voteRes.status).toBe(200);
      expect(voteRes.body.recorded).toBe(true);
    } finally {
      sse.close();
      await deleteVotingSession(adminClient, rc.id);
      await deleteVotingSession(adminClient, vote.id);
    }
  });
});
