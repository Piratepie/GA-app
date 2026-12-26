import {
  createCategory,
  createEvent,
  createTopic,
  createVotingSession,
  deleteVotingSession,
  expect,
  PERSONAS,
  patchConfig,
  SseClient,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 1 — F12: Realtime SSE Hub & pg-boss Infrastructure', () => {
    test('T1-F12-01: GET /health is public and confirms API and PostgreSQL readiness without leaking secrets @m1', async ({
      anonClient,
    }) => {
      const res = await anonClient.get<{ status: string; db: string; timestamp: string }>(
        '/health',
      );
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.db).toBe('ok');
      expect(Number.isFinite(Date.parse(res.body.timestamp))).toBe(true);
      expect(res.rawText).not.toContain('SESSION_SECRET');
      expect(res.rawText).not.toContain('DATABASE_URL');
      expect(res.rawText).not.toContain('postgresql://');
    });

    test('T1-F12-02: Authenticated user connects to GET /api/v1/sse/user, receives connected frame and live config.updated push < 1s @m1 @sse', async ({
      adminClient,
      clientAs,
    }) => {
      const delClient = await clientAs('delegateNL');
      const cookieHeader = await delClient.extractCookieHeader();
      const sse = await SseClient.open('/api/v1/sse/user', cookieHeader);
      try {
        expect(sse.status).toBe(200);
        expect(sse.headers['content-type'] ?? '').toContain('text/event-stream');
        expect(sse.headers['cache-control'] ?? '').toContain('no-cache');

        const connected = await sse.waitForEvent((f) => f.event === 'connected', 5_000);
        const payload = connected.data as { channel?: string; timestamp?: string };
        expect(payload.channel).toBe(`user:${PERSONAS.delegateNL.id}`);

        await withConfigBackup(adminClient, async (orig) => {
          const { frame, latencyMs } = await sse.measureLatency(
            async () => {
              const res = await patchConfig(adminClient, { appSubtitle: orig.appSubtitle });
              expect(res.status).toBe(200);
            },
            (f) => f.event === 'config.updated',
            1_000,
          );
          expect(frame.event).toBe('config.updated');
          expect(latencyMs).toBeLessThan(1_000);
        });
      } finally {
        sse.close();
      }
    });

    test('T1-F12-03: Authenticated user connects to GET /api/v1/sse/topics/:id for a published topic @m3 @sse', async ({
      adminClient,
      clientAs,
    }) => {
      const cat = await createCategory(adminClient);
      const evt = await createEvent(adminClient);
      let topicId: string | undefined;
      try {
        const topic = await createTopic(adminClient, {
          type: 'LIVE',
          name: `SSE Live ${uniqueRunId('sse')}`,
          content: '<p>SSE live topic</p>',
          categoryId: cat.id,
          eventId: evt.id,
          publishedSince: new Date().toISOString(),
          mustBeSigned: false,
          appreciations: true,
        });
        topicId = topic.id;
        const delClient = await clientAs('delegateNL');
        const sse = await SseClient.open(
          `/api/v1/sse/topics/${topic.id}`,
          await delClient.extractCookieHeader(),
        );
        try {
          expect(sse.status).toBe(200);
          expect(sse.headers['content-type'] ?? '').toContain('text/event-stream');
          const connected = await sse.waitForEvent((f) => f.event === 'connected', 5_000);
          expect(connected.event).toBe('connected');
        } finally {
          sse.close();
        }
      } finally {
        if (topicId) await adminClient.delete(`/api/v1/topics/${topicId}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T1-F12-04: Admin connects to GET /api/v1/sse/voting-sessions/:id @m2 @sse', async ({
      adminClient,
    }) => {
      const session = await createVotingSession(adminClient, {
        name: `SSE Voting ${uniqueRunId('ssev')}`,
        description: 'SSE check',
        type: 'FORM_SECRET',
        isWeighted: false,
        scrutineers: [PERSONAS.scrutineer.id],
      });
      try {
        const sse = await SseClient.open(
          `/api/v1/sse/voting-sessions/${session.id}`,
          await adminClient.extractCookieHeader(),
        );
        try {
          expect(sse.status).toBe(200);
          expect(sse.headers['content-type'] ?? '').toContain('text/event-stream');
          const connected = await sse.waitForEvent((f) => f.event === 'connected', 5_000);
          expect(connected.event).toBe('connected');
        } finally {
          sse.close();
        }
      } finally {
        await deleteVotingSession(adminClient, session.id);
      }
    });

    test('T1-F12-05: Email delivery pipeline sends test email end-to-end into Mailpit @m1 @mailpit', async ({
      adminClient,
      mailpit,
    }) => {
      const since = new Date();
      const res = await adminClient.post<{ sentTo: string; messageId: string }>(
        '/api/v1/configurations/email-templates/notify-new-question/en/test',
        {},
      );
      expect(res.status).toBe(200);
      expect(res.body.sentTo.toLowerCase()).toBe(PERSONAS.admin.email.toLowerCase());

      const msg = await mailpit.waitForEmail({
        to: PERSONAS.admin.email,
        receivedAfter: since,
        timeoutMs: 10_000,
      });
      expect(msg.From.Address.length).toBeGreaterThan(0);
      expect(msg.Subject.length).toBeGreaterThan(0);
      expect(msg.HTML.length).toBeGreaterThan(0);
    });
  });
