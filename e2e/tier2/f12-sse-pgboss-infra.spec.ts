import {
  assertCanonicalError,
  createVotingSession,
  deleteVotingSession,
  expect,
  PERSONAS,
  SseClient,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 2 — F12: Realtime SSE Hub & Route Policy Security', () => {
  test('T2-F12-01: Non-scrutineers connecting to /api/v1/sse/voting-sessions/:id are rejected with 403 @m2 @sse @security @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const session = await createVotingSession(adminClient, {
      name: `SSE Guard ${uniqueRunId('sseg')}`,
      description: 'Scrutineer SSE guard',
      type: 'FORM_SECRET',
      isWeighted: false,
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      for (const role of ['delegateNL', 'dashboardMgr', 'oppMgr'] as const) {
        const client = await clientAs(role);
        const sse = await SseClient.open(
          `/api/v1/sse/voting-sessions/${session.id}`,
          await client.extractCookieHeader(),
        );
        try {
          expect(sse.status).toBe(403);
        } finally {
          sse.close();
        }
      }
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T2-F12-02: Unauthenticated client connecting to /api/v1/sse/user receives 401 UNAUTHORIZED @m1 @sse @security', async ({
    anonClient,
  }) => {
    const res = await anonClient.get('/api/v1/sse/user');
    expect(res.status).toBe(401);
    expect(assertCanonicalError(res).error.code).toBe('UNAUTHORIZED');
  });

  test('T2-F12-03: Connecting to SSE for non-existent topic or voting session returns 404 @m3 @sse', async ({
    adminClient,
    anonClient,
  }) => {
    // Prove both SSE routes are actually mounted behind auth middleware (unmounted routes return 404 instead of 401)
    const anonTopicRes = await anonClient.get('/api/v1/sse/topics/nonexistent-topic-id-000');
    expect(anonTopicRes.status).toBe(401);
    expect(assertCanonicalError(anonTopicRes).error.code).toBe('UNAUTHORIZED');

    const anonVoteRes = await anonClient.get(
      '/api/v1/sse/voting-sessions/nonexistent-session-id-000',
    );
    expect(anonVoteRes.status).toBe(401);
    expect(assertCanonicalError(anonVoteRes).error.code).toBe('UNAUTHORIZED');

    const topicRes = await adminClient.get('/api/v1/sse/topics/nonexistent-topic-id-000');
    expect(topicRes.status).toBe(404);
    const topicErr = assertCanonicalError(topicRes);
    expect(topicErr.error.message).not.toMatch(/^(API route not found|Route GET .* not found)$/i);

    const voteRes = await adminClient.get('/api/v1/sse/voting-sessions/nonexistent-session-id-000');
    expect(voteRes.status).toBe(404);
    const voteErr = assertCanonicalError(voteRes);
    expect(voteErr.error.message).not.toMatch(/^(API route not found|Route GET .* not found)$/i);
  });

  test('T2-F12-04: Rapid 10-cycle connect/abort on /api/v1/sse/user leaks zero connections and keeps API healthy @m1 @sse', async ({
    anonClient,
    clientAs,
  }) => {
    const delClient = await clientAs('delegateNL');
    const cookie = await delClient.extractCookieHeader();

    for (let i = 0; i < 10; i += 1) {
      const stream = await SseClient.open('/api/v1/sse/user', cookie);
      try {
        expect(stream.status).toBe(200);
        await stream.waitForEvent((f) => f.event === 'connected', 5_000);
      } finally {
        stream.close();
      }
    }

    const eleventh = await SseClient.open('/api/v1/sse/user', cookie);
    try {
      expect(eleventh.status).toBe(200);
      await eleventh.waitForEvent((f) => f.event === 'connected', 5_000);
    } finally {
      eleventh.close();
    }

    const health = await anonClient.get<{ status: string }>('/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');
  });

  test('T2-F12-05: Core Invariant #1 (Route Policy Sweep) — unauthenticated requests to all protected M1 endpoints return strictly 401 @m1 @security @invariant', async ({
    anonClient,
  }) => {
    const protectedEndpoints: Array<{
      method: 'GET' | 'POST' | 'PUT' | 'PATCH';
      path: string;
      body?: unknown;
    }> = [
      { method: 'GET', path: '/api/v1/auth/me' },
      { method: 'POST', path: '/api/v1/auth/logout' },
      { method: 'GET', path: '/api/v1/configurations' },
      { method: 'PATCH', path: '/api/v1/configurations', body: {} },
      { method: 'GET', path: '/api/v1/configurations/users' },
      { method: 'GET', path: '/api/v1/configurations/email-templates' },
      { method: 'GET', path: '/api/v1/configurations/email-templates/notify-new-question/en' },
      { method: 'POST', path: '/api/v1/media/images' },
      { method: 'POST', path: '/api/v1/media/attachments' },
      { method: 'GET', path: '/api/v1/categories' },
      { method: 'POST', path: '/api/v1/categories', body: { name: 'X', color: 'ESNcyan' } },
      { method: 'GET', path: '/api/v1/events' },
      { method: 'POST', path: '/api/v1/events', body: { name: 'X' } },
      { method: 'GET', path: '/api/v1/sse/user' },
    ];

    for (const ep of protectedEndpoints) {
      const res =
        ep.method === 'GET'
          ? await anonClient.get(ep.path)
          : ep.method === 'POST'
            ? await anonClient.post(ep.path, ep.body)
            : ep.method === 'PATCH'
              ? await anonClient.patch(ep.path, ep.body)
              : await anonClient.put(ep.path, ep.body);
      expect(res.status, `Expected 401 on ${ep.method} ${ep.path}`).toBe(401);
      expect(assertCanonicalError(res).error.code).toBe('UNAUTHORIZED');
    }

    // Confirm explicitly public routes remain reachable without session
    expect((await anonClient.get('/health')).status).toBe(200);
    expect((await anonClient.get('/api/v1/configurations/public')).status).toBe(200);
    expect((await anonClient.get('/api/v1/auth/providers')).status).toBe(200);
    expect((await anonClient.get('/api/v1/auth/cas/login', { maxRedirects: 0 })).status).toBe(302);
  });
});
