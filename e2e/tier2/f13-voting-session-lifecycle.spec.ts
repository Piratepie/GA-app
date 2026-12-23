import type { VotingSessionDto } from '../fixtures/index.js';
import {
  assertCanonicalError,
  createEvent,
  createVotingSession,
  expect,
  futureIso,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 2 — F13: Voting Session Lifecycle Negative & Security', () => {
  test('T2-F13-01: Permission matrix — only Admin can create voting sessions @m2 @security @invariant', async ({
    anonClient,
    clientAs,
  }) => {
    const payload = {
      name: `Unauthorized ${uniqueRunId('vunauth')}`,
      type: 'FORM_SECRET',
      isWeighted: false,
    };

    const anonRes = await anonClient.post('/api/v1/voting-sessions', payload);
    expect(anonRes.status).toBe(401);
    assertCanonicalError(anonRes);

    for (const role of ['scrutineer', 'dashboardMgr', 'oppMgr', 'delegateNL'] as const) {
      const client = await clientAs(role);
      const res = await client.post('/api/v1/voting-sessions', payload);
      expect(res.status).toBe(403);
      assertCanonicalError(res);
    }
  });

  test('T2-F13-02: Unassigned scrutineer and delegate cannot read draft session or mutate it @m2 @security @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('vpriv');
    const session = await createVotingSession(adminClient, {
      name: `PrivateDraft ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: null,
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      for (const role of ['delegateIT', 'delegateNL'] as const) {
        const client = await clientAs(role);
        expect([403, 404]).toContain(
          (await client.get(`/api/v1/voting-sessions/${session.id}`)).status,
        );
        expect(
          (await client.put(`/api/v1/voting-sessions/${session.id}`, { name: 'Hack' })).status,
        ).toBe(403);
        expect((await client.post(`/api/v1/voting-sessions/${session.id}/archive`)).status).toBe(
          403,
        );
        expect((await client.delete(`/api/v1/voting-sessions/${session.id}`)).status).toBe(403);
      }
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F13-03: Immutability of isWeighted and type on PUT /api/v1/voting-sessions/:id @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('vimm');
    const session = await createVotingSession(adminClient, {
      name: `Immutable ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: true,
    });

    try {
      const putRes = await adminClient.put(`/api/v1/voting-sessions/${session.id}`, {
        name: session.name,
        type: 'FORM_PUBLIC',
        isWeighted: false,
      });
      expect([200, 400, 409]).toContain(putRes.status);

      const reread = await adminClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      expect(reread.status).toBe(200);
      expect(reread.body.isWeighted).toBe(true);
      expect(reread.body.type).toBe('FORM_SECRET');
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F13-04: Lock edits after start — PUT on started session returns 409 @m2 @security', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('vlock');
    const session = await createVotingSession(adminClient, {
      name: `Locked ${runId}`,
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
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `L-${runId}`,
                label: `L ${runId}`,
                weight: 1,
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

      const editRes = await adminClient.put(`/api/v1/voting-sessions/${session.id}`, {
        name: 'Tampered',
        description: 'Changed after start',
      });
      expect(editRes.status).toBe(409);
      assertCanonicalError(editRes);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F13-05: Future scheduled publishedSince remains hidden from delegates until timestamp arrives @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('vfut');
    const scrutClient = await clientAs('scrutineer');
    const delClient = await clientAs('delegateNL');

    const session = await createVotingSession(adminClient, {
      name: `Scheduled ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: futureIso(60),
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      const delList = await delClient.get<{ sessions: VotingSessionDto[] }>(
        '/api/v1/voting-sessions',
      );
      expect(delList.status).toBe(200);
      expect(delList.body.sessions.some((s) => s.id === session.id)).toBe(false);
      expect([403, 404]).toContain(
        (await delClient.get(`/api/v1/voting-sessions/${session.id}`)).status,
      );
      expect((await scrutClient.get(`/api/v1/voting-sessions/${session.id}`)).status).toBe(200);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T2-F13-06: Bug #20 regression — filtering ?eventId= never crashes when null-event sessions exist @m2 @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('vbug20');
    const delClient = await clientAs('delegateNL');
    const evt = await createEvent(adminClient, `Evt20 ${runId}`);
    const s1 = await createVotingSession(adminClient, {
      name: `Null1 ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      eventId: null,
      publishedSince: new Date().toISOString(),
    });
    const s2 = await createVotingSession(adminClient, {
      name: `WithEvt ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
    });

    try {
      const match = await delClient.get<{ sessions: VotingSessionDto[] }>(
        `/api/v1/voting-sessions?eventId=${encodeURIComponent(evt.id)}`,
      );
      expect(match.status).toBe(200);
      expect(match.body.sessions.map((s) => s.id)).toContain(s2.id);
      expect(match.body.sessions.map((s) => s.id)).not.toContain(s1.id);

      const empty = await delClient.get<{ sessions: VotingSessionDto[] }>(
        '/api/v1/voting-sessions?eventId=nonexistent-evt-id',
      );
      expect(empty.status).toBe(200);
      expect(empty.body.sessions).toEqual([]);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${s1.id}`);
      await adminClient.delete(`/api/v1/voting-sessions/${s2.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
