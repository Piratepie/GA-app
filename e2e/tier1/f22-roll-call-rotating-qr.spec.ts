import type { VotingSessionDto } from '../fixtures/index.js';
import {
  assertWcagAA,
  createEvent,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  openInRoom,
  PERSONAS,
  readCheckInCode,
  SseClient,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

async function setupRollCall(
  adminClient: Parameters<typeof createVotingSession>[0],
  runId: string,
  eventId: string | null = null,
) {
  const session = await createVotingSession(adminClient, {
    name: `RollCall ${runId}`,
    type: 'ROLL_CALL',
    isWeighted: false,
    eventId,
    publishedSince: new Date().toISOString(),
  });
  expect(
    (
      await adminClient.post(`/api/v1/seat-lists/${eventId ?? session.id}/seats`, {
        voters: [
          {
            voterIdentifier: `RC1-${runId}`,
            label: `ESN NL ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateNL.id,
          },
          {
            voterIdentifier: `RC2-${runId}`,
            label: `ESN IT ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.delegateIT.id,
          },
          {
            voterIdentifier: `RC3-${runId}`,
            label: `ESN DE ${runId}`,
            weight: 1,
            holderUserId: PERSONAS.restrictedUser.id,
          },
        ],
      })
    ).status,
  ).toBe(201);
  await openInRoom(adminClient, session.id);
  const d = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
  return {
    session: d.body,
    t1: d.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateNL.id)?.id ?? '',
    t2: d.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateIT.id)?.id ?? '',
    t3: d.body.tickets?.find((t) => t.holderUserId === PERSONAS.restrictedUser.id)?.id ?? '',
  };
}

test.describe('Tier 1 — F22: ROLL_CALL & Rotating-QR Self Check-In', () => {
  test('T1-F22-01: A delegate scans the QR code and types the next number from the screen @m2 @ui @wcag', async ({
    adminClient,
    browser,
  }) => {
    const { session } = await setupRollCall(adminClient, uniqueRunId('rc1'));
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const laptop = await browser.newContext();
    const page = await phone.newPage();
    const screen = await laptop.newPage();

    try {
      await loginAs(screen, PERSONAS.admin.id);
      const qrRequest = '**/roll-call/qr-token';
      const firstCode = screen.waitForResponse(qrRequest);
      await screen.goto(`${e2eEnv.baseUrl}/voting/${session.id}/manage`);
      await screen.getByRole('button', { name: 'Check-in code' }).click();
      const { checkInUrl, number } = await (await firstCode).json();
      await expect(screen.getByText(number, { exact: true })).toBeVisible();

      await loginAs(page, PERSONAS.delegateNL.id);
      await page.goto(checkInUrl);
      const input = page.getByLabel('The next number on the screen');
      const present = page.getByRole('button', { name: 'I am present' });
      await assertWcagAA(page, 'F22 check-in');

      // Somebody who only has a picture of the screen
      await input.fill(number);
      await present.click();
      await expect(page.getByText('This number was already on the screen')).toBeVisible();

      // The screen changes the number by itself
      const next = await (await screen.waitForResponse(qrRequest)).json();
      await expect(screen.getByText(next.number, { exact: true })).toBeVisible();
      await input.fill(next.number);
      await present.click();
      await expect(page.getByText('You are registered as present')).toBeVisible();
    } finally {
      await phone.close();
      await laptop.close();
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F22-02: Delegate QR check-in pushes live SSE attendance update to scrutineer < 1s @m2 @sse', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('rc2');
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');
    const { session, t1 } = await setupRollCall(adminClient, runId);

    const sse = await SseClient.open(
      `/api/v1/sse/voting-sessions/${session.id}`,
      await scrutClient.extractCookieHeader(),
    );
    try {
      expect(sse.status).toBe(200);
      await sse.waitForEvent((f) => f.event === 'connected', 5_000);

      const code = await readCheckInCode(adminClient, session.id);

      const { frame } = await sse.measureLatency(
        async () => {
          const r = await nlClient.post(
            `/api/v1/voting-sessions/${session.id}/roll-call/check-in`,
            code,
          );
          expect(r.status).toBe(200);
        },
        (f) => f.rawData.includes(t1),
        1_000,
      );
      expect(frame.rawData).toContain(t1);
    } finally {
      sse.close();
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F22-03: Multi-seat proxy delegate scanning Roll Call QR marks all held seats present @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('rc3');
    const scrutClient = await clientAs('scrutineer');
    const nlClient = await clientAs('delegateNL');

    const session = await createVotingSession(adminClient, {
      name: `RCProxy ${runId}`,
      type: 'ROLL_CALL',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });

    try {
      expect(
        (
          await adminClient.post(`/api/v1/seat-lists/${session.id}/seats`, {
            voters: [
              {
                voterIdentifier: `P1-${runId}`,
                label: `Own ${runId}`,
                weight: 1,
                holderUserId: PERSONAS.delegateNL.id,
              },
              {
                voterIdentifier: `P2-${runId}`,
                label: `Proxy ${runId}`,
                weight: 1,
                holderUserId: PERSONAS.delegateNL.id,
              },
            ],
          })
        ).status,
      ).toBe(201);
      await openInRoom(adminClient, session.id);

      const code = await readCheckInCode(adminClient, session.id);

      expect(
        (await nlClient.post(`/api/v1/voting-sessions/${session.id}/roll-call/check-in`, code))
          .status,
      ).toBe(200);

      const roll = await scrutClient.get<{ tickets: Array<{ presentAt: string | null }> }>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      expect(roll.status).toBe(200);
      expect(roll.body.tickets.every((t) => t.presentAt !== null)).toBe(true);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F22-04: Scrutineer manual override ticks offline seat present and publishes final attendance @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('rc4');
    const nlClient = await clientAs('delegateNL');
    const { session, t1, t2 } = await setupRollCall(adminClient, runId);

    try {
      const pubRes = await adminClient.post(
        `/api/v1/voting-sessions/${session.id}/roll-call/results`,
        {
          presentSeatIds: [t1, t2],
          publish: true,
        },
      );
      expect(pubRes.status).toBe(200);

      const results = await nlClient.get(`/api/v1/voting-sessions/${session.id}/results`);
      expect(results.status).toBe(200);
      expect(results.rawText).toContain(`ESN NL ${runId}`);
      expect(results.rawText).toContain(`ESN IT ${runId}`);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F22-05: A delegate who missed the roll call can only vote after being marked present @ui @m2', async ({
    adminClient,
    clientAs,
    page,
  }) => {
    const runId = uniqueRunId('rc5');
    const itClient = await clientAs('delegateIT');
    const evt = await createEvent(adminClient, `RCEvt ${runId}`);
    const { session: rcSession } = await setupRollCall(adminClient, runId, evt.id);

    const voteSession = await createVotingSession(adminClient, {
      name: `NonGatedVote ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
    });

    try {
      const rollCall = await adminClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${rcSession.id}`,
      );
      const nl = rollCall.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateNL.id);
      await adminClient.put(`/api/v1/voting-sessions/${rcSession.id}/tickets/${nl?.id}/presence`, {
        present: true,
      });
      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${voteSession.id}/ballots`, {
            ballots: [{ text: 'Motion', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${voteSession.id}/start`, {
            endsAt: futureIso(20),
            timezone: 'Europe/Brussels',
            sendOpenEmail: false,
          })
        ).status,
      ).toBe(200);

      const d = await adminClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${voteSession.id}`,
      );
      const b = d.body.ballots?.[0];
      const seat = d.body.tickets?.find((t) => t.holderUserId === PERSONAS.delegateIT.id);
      const ticketId = seat?.id ?? '';

      const castVote = () =>
        itClient.post<{ recorded: boolean }>(`/api/v1/voting-sessions/${voteSession.id}/vote`, {
          ticketId,
          idempotencyKey: `late-${runId}`,
          choices: [{ ballotId: b?.id, optionId: b?.options[0]?.id }],
        });
      expect((await castVote()).status).toBe(403);
      await loginAs(page, PERSONAS.delegateIT.id);
      await page.goto(`${e2eEnv.baseUrl}/voting/${voteSession.id}`);
      await expect(page.getByText(/cannot vote: not present at the last roll call/)).toBeVisible();

      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/voting/${voteSession.id}/manage`);
      const letIn = page.getByRole('button', { name: new RegExp(`^Mark present.*${seat?.label}`) });
      await letIn.click();
      await expect(letIn).toHaveCount(0);
      const voteRes = await castVote();
      expect(voteRes.status).toBe(200);
      expect(voteRes.body.recorded).toBe(true);
    } finally {
      await deleteVotingSession(adminClient, voteSession.id);
      await deleteVotingSession(adminClient, rcSession.id);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
