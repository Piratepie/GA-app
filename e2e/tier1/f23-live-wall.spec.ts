import type { AuthUserDto } from '../fixtures/index.js';
import {
  createCategory,
  createEvent,
  createTopic,
  e2eEnv,
  expect,
  futureIso,
  loginViaCasUI,
  PERSONAS,
  SseClient,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 1 — F23: Live Topics & Real-Time Messages (SSE < 1s)', () => {
    test('T1-F23-01: Create LIVE topic defaults to closed, then open for plenary @m3 @ui', async ({
      adminClient,
      browser,
    }) => {
      const runId = uniqueRunId('live1');
      const cat = await createCategory(adminClient, `LCat ${runId}`);
      const evt = await createEvent(adminClient, `LEvt ${runId}`);
      const shouldBeLiveAt = futureIso(30);

      const topic = await createTopic(adminClient, {
        type: 'LIVE',
        name: `Plenary QA ${runId}`,
        content: '<p>Live plenary</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        mustBeSigned: false,
        appreciations: true,
        shouldBeLiveAt,
      });

      const context = await browser.newContext();
      const page = await context.newPage();
      try {
        expect(topic.closedAt).not.toBeNull();
        expect(topic.mustBeSigned).toBe(false);
        expect(topic.appreciations).toBe(true);

        await loginViaCasUI(page, PERSONAS.delegateNL.id);
        await page.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/live`);
        await expect(page.getByText(/closed/i)).toBeVisible();

        const openRes = await adminClient.post<{ closedAt: string | null }>(
          `/api/v1/topics/${topic.id}/open`,
        );
        expect(openRes.status).toBe(200);
        expect(openRes.body.closedAt).toBeNull();

        await page.reload();
        await expect(
          page.getByRole('button', { name: /question|post|send/i }).first(),
        ).toBeEnabled();
      } finally {
        await context.close();
        await adminClient.delete(`/api/v1/topics/${topic.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T1-F23-02: Real-time signed QUESTION broadcast over SSE < 1s @m3 @sse', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('live2');
      const cat = await createCategory(adminClient);
      const evt = await createEvent(adminClient);
      const topic = await createTopic(adminClient, {
        type: 'LIVE',
        name: `LiveQ ${runId}`,
        content: '<p>Live</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        mustBeSigned: false,
        appreciations: true,
      });
      expect((await adminClient.post(`/api/v1/topics/${topic.id}/open`)).status).toBe(200);

      const aClient = await clientAs('delegateNL');
      const bClient = await clientAs('delegateIT');
      const sse = await SseClient.open(
        `/api/v1/sse/topics/${topic.id}`,
        await bClient.extractCookieHeader(),
      );

      try {
        expect(sse.status).toBe(200);
        await sse.waitForEvent((f) => f.event === 'connected', 5_000);

        const { frame, latencyMs } = await sse.measureLatency(
          async () => {
            const postRes = await aClient.post(`/api/v1/topics/${topic.id}/messages`, {
              type: 'QUESTION',
              summary: `Budget clarification ${runId}`,
              text: 'Can you detail travel costs?',
              anonymous: false,
            });
            expect(postRes.status).toBe(201);
          },
          (f) => f.rawData.includes(`Budget clarification ${runId}`),
          1_000,
        );
        expect(latencyMs).toBeLessThan(1_000);
        expect(frame.rawData).toContain(PERSONAS.delegateNL.firstName);
      } finally {
        sse.close();
        await adminClient.delete(`/api/v1/topics/${topic.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T1-F23-03: Real-time APPRECIATION broadcast over SSE < 1s @m3 @sse', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('live3');
      const cat = await createCategory(adminClient);
      const evt = await createEvent(adminClient);
      const topic = await createTopic(adminClient, {
        type: 'LIVE',
        name: `LiveApp ${runId}`,
        content: '<p>Live</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        mustBeSigned: false,
        appreciations: true,
      });
      await adminClient.post(`/api/v1/topics/${topic.id}/open`);

      const aClient = await clientAs('delegateNL');
      const bClient = await clientAs('delegateIT');
      const sse = await SseClient.open(
        `/api/v1/sse/topics/${topic.id}`,
        await bClient.extractCookieHeader(),
      );

      try {
        await sse.waitForEvent((f) => f.event === 'connected', 5_000);
        const { frame } = await sse.measureLatency(
          async () => {
            const r = await aClient.post(`/api/v1/topics/${topic.id}/messages`, {
              type: 'APPRECIATION',
              text: `Huge thanks OC ${runId}`,
              anonymous: false,
            });
            expect(r.status).toBe(201);
          },
          (f) => f.rawData.includes(`Huge thanks OC ${runId}`),
          1_000,
        );
        expect(frame.rawData).toContain('APPRECIATION');
      } finally {
        sse.close();
        await adminClient.delete(`/api/v1/topics/${topic.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T1-F23-04: Anonymous posting strips authorUserId for attendees on QUESTION and APPRECIATION @m3 @invariant', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('live4');
      const cat = await createCategory(adminClient);
      const evt = await createEvent(adminClient);
      const t1 = await createTopic(adminClient, {
        type: 'LIVE',
        name: `Anon1 ${runId}`,
        content: '<p>Live</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        mustBeSigned: false,
        appreciations: true,
      });
      const t2 = await createTopic(adminClient, {
        type: 'LIVE',
        name: `Anon2 ${runId}`,
        content: '<p>Live</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        mustBeSigned: true,
        appreciations: true,
      });
      await adminClient.post(`/api/v1/topics/${t1.id}/open`);
      await adminClient.post(`/api/v1/topics/${t2.id}/open`);

      const aClient = await clientAs('delegateNL');
      const bClient = await clientAs('delegateIT');

      try {
        expect(
          (
            await aClient.post(`/api/v1/topics/${t1.id}/messages`, {
              type: 'QUESTION',
              summary: `Anon Q ${runId}`,
              text: 'Details',
              anonymous: true,
            })
          ).status,
        ).toBe(201);

        // Even when mustBeSigned=true, APPRECIATION can be anonymous
        expect(
          (
            await aClient.post(`/api/v1/topics/${t2.id}/messages`, {
              type: 'APPRECIATION',
              text: `Anon Kudos ${runId}`,
              anonymous: true,
            })
          ).status,
        ).toBe(201);

        for (const topicId of [t1.id, t2.id]) {
          const listRes = await bClient.get(`/api/v1/topics/${topicId}/messages`);
          expect(listRes.status).toBe(200);
          expect(listRes.rawText).not.toContain('authorUserId');
          expect(listRes.rawText).not.toContain(PERSONAS.delegateNL.id);
          expect(listRes.rawText).not.toContain(PERSONAS.delegateNL.email);
        }
      } finally {
        await adminClient.delete(`/api/v1/topics/${t1.id}`);
        await adminClient.delete(`/api/v1/topics/${t2.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T1-F23-05: Live message upvote toggle, SSE sync < 1s, and upvoters list @m3 @sse', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('live5');
      const cat = await createCategory(adminClient);
      const evt = await createEvent(adminClient);
      const topic = await createTopic(adminClient, {
        type: 'LIVE',
        name: `LiveUpv ${runId}`,
        content: '<p>Live</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        mustBeSigned: false,
        appreciations: true,
      });
      await adminClient.post(`/api/v1/topics/${topic.id}/open`);

      const aClient = await clientAs('delegateNL');
      const bClient = await clientAs('delegateIT');
      const created = await aClient.post<{ id: string }>(`/api/v1/topics/${topic.id}/messages`, {
        type: 'QUESTION',
        summary: `UpvTarget ${runId}`,
        text: 'Body',
        anonymous: false,
      });
      expect(created.status).toBe(201);
      const msgId = created.body.id;

      const sse = await SseClient.open(
        `/api/v1/sse/topics/${topic.id}`,
        await bClient.extractCookieHeader(),
      );

      try {
        await sse.waitForEvent((f) => f.event === 'connected', 5_000);
        await sse.measureLatency(
          async () => {
            const r = await aClient.post(`/api/v1/topics/${topic.id}/messages/${msgId}/upvotes`);
            expect([200, 201]).toContain(r.status);
          },
          (f) => f.rawData.includes(msgId),
          1_000,
        );

        const upvoters = await bClient.get(`/api/v1/topics/${topic.id}/messages/${msgId}/upvotes`);
        expect(upvoters.status).toBe(200);
        expect(upvoters.rawText).toContain(PERSONAS.delegateNL.firstName);

        const remove = await aClient.delete(`/api/v1/topics/${topic.id}/messages/${msgId}/upvotes`);
        expect([200, 204]).toContain(remove.status);
      } finally {
        sse.close();
        await adminClient.delete(`/api/v1/topics/${topic.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T1-F23-06: Mark complete (author & admin), undo complete (admin), and delete (author) @m3 @sse', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('live6');
      const cat = await createCategory(adminClient);
      const evt = await createEvent(adminClient);
      const topic = await createTopic(adminClient, {
        type: 'LIVE',
        name: `LiveMod ${runId}`,
        content: '<p>Live</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        mustBeSigned: false,
        appreciations: true,
      });
      await adminClient.post(`/api/v1/topics/${topic.id}/open`);

      const aClient = await clientAs('delegateNL');
      const m1 = await aClient.post<{ id: string }>(`/api/v1/topics/${topic.id}/messages`, {
        type: 'QUESTION',
        summary: `M1 ${runId}`,
        text: 'One',
        anonymous: false,
      });
      const m2 = await aClient.post<{ id: string }>(`/api/v1/topics/${topic.id}/messages`, {
        type: 'QUESTION',
        summary: `M2 ${runId}`,
        text: 'Two',
        anonymous: false,
      });

      try {
        const done = await aClient.post<{ completedAt: string | null }>(
          `/api/v1/topics/${topic.id}/messages/${m1.body.id}/mark-complete`,
        );
        expect(done.status).toBe(200);
        expect(done.body.completedAt).not.toBeNull();

        const undone = await adminClient.post<{ completedAt: string | null }>(
          `/api/v1/topics/${topic.id}/messages/${m1.body.id}/undo-complete`,
        );
        expect(undone.status).toBe(200);
        expect(undone.body.completedAt).toBeNull();

        const del = await aClient.delete(`/api/v1/topics/${topic.id}/messages/${m2.body.id}`);
        expect([200, 204]).toContain(del.status);
      } finally {
        await adminClient.delete(`/api/v1/topics/${topic.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T1-F23-07: Admin atomic delete-and-ban on anonymous live message bans author immediately @m3 @sse @invariant', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('live7');
      await withConfigBackup(adminClient, async () => {
        const cat = await createCategory(adminClient);
        const evt = await createEvent(adminClient);
        const topic = await createTopic(adminClient, {
          type: 'LIVE',
          name: `DelBan ${runId}`,
          content: '<p>Live</p>',
          categoryId: cat.id,
          eventId: evt.id,
          publishedSince: new Date().toISOString(),
          mustBeSigned: false,
          appreciations: true,
        });
        await adminClient.post(`/api/v1/topics/${topic.id}/open`);

        const targetClient = await clientAs('delegateIT');
        const observerClient = await clientAs('delegateNL');

        const anonMsg = await targetClient.post<{ id: string }>(
          `/api/v1/topics/${topic.id}/messages`,
          {
            type: 'QUESTION',
            summary: `Abusive ${runId}`,
            text: 'Spam',
            anonymous: true,
          },
        );
        expect(anonMsg.status).toBe(201);

        const sse = await SseClient.open(
          `/api/v1/sse/topics/${topic.id}`,
          await observerClient.extractCookieHeader(),
        );
        try {
          await sse.waitForEvent((f) => f.event === 'connected', 5_000);
          const { frame } = await sse.measureLatency(
            async () => {
              const res = await adminClient.post(
                `/api/v1/topics/${topic.id}/messages/${anonMsg.body.id}/delete-and-ban`,
              );
              expect([200, 204]).toContain(res.status);
            },
            (f) => f.rawData.includes(anonMsg.body.id),
            1_000,
          );
          expect(frame.rawData).not.toContain(PERSONAS.delegateIT.id);

          const me = await targetClient.get<AuthUserDto>('/api/v1/auth/me');
          expect(me.status).toBe(200);
          expect(me.body.isBanned).toBe(true);

          const retrySigned = await targetClient.post(`/api/v1/topics/${topic.id}/messages`, {
            type: 'QUESTION',
            summary: 'Blocked',
            text: 'Blocked',
            anonymous: false,
          });
          expect(retrySigned.status).toBe(403);

          const retryAnon = await targetClient.post(`/api/v1/topics/${topic.id}/messages`, {
            type: 'QUESTION',
            summary: 'Blocked anon',
            text: 'Blocked',
            anonymous: true,
          });
          expect(retryAnon.status).toBe(403);
        } finally {
          sse.close();
          await adminClient.delete(`/api/v1/topics/${topic.id}`);
          await adminClient.delete(`/api/v1/categories/${cat.id}`);
          await adminClient.delete(`/api/v1/events/${evt.id}`);
        }
      });
    });
  });
