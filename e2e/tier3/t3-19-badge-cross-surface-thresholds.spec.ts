import {
  createCategory,
  createEvent,
  createTopic,
  expect,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 3 — T3-19: Cross-Surface Badge Thresholds (LOVE_GIVER, NEWCOMER, CHEERGIVER, QUESTIONS_MASTER)', () => {
  test('T3-19: Exact cross-surface badge thresholds across Standard Q&A and Live Wall @m5', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('t319');
    const freshClient = await clientAs('restrictedUser');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);

    const std = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `S319 ${runId}`,
      content: '<p>Std</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const live = await createTopic(adminClient, {
      type: 'LIVE',
      name: `L319 ${runId}`,
      content: '<p>Live</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      mustBeSigned: false,
      appreciations: true,
    });
    expect((await adminClient.post(`/api/v1/topics/${live.id}/open`)).status).toBe(200);

    try {
      // 8 standard question upvotes + 7 live message upvotes = 15 -> LOVE_GIVER
      const qIds: string[] = [];
      for (let i = 0; i < 8; i += 1) {
        const q = await adminClient.post<{ id: string }>(`/api/v1/topics/${std.id}/posts`, {
          kind: 'QUESTION',
          summary: `SeedQ${i} ${runId}`,
          text: 'Body',
        });
        expect(q.status).toBe(201);
        qIds.push(q.body.id);
        expect(
          (await freshClient.post(`/api/v1/topics/${std.id}/posts/${q.body.id}/reactions`)).status,
        ).toBe(200);
      }
      for (let i = 0; i < 7; i += 1) {
        const m = await adminClient.post<{ id: string }>(`/api/v1/topics/${live.id}/posts`, {
          kind: 'QUESTION',
          summary: `SeedM${i} ${runId}`,
          text: 'Body',
          anonymous: false,
        });
        expect(m.status).toBe(201);
        expect(
          (await freshClient.post(`/api/v1/topics/${live.id}/posts/${m.body.id}/reactions`)).status,
        ).toBe(200);
      }

      // 15 answer claps -> CHEERGIVER
      const answerer = await clientAs('delegateIT');
      const firstQId = qIds[0] ?? '';
      for (let i = 0; i < 15; i += 1) {
        const a = await answerer.post<{ id: string }>(`/api/v1/topics/${std.id}/posts`, {
          kind: 'ANSWER',
          parentId: firstQId,
          text: `Ans ${i}`,
        });
        expect(a.status).toBe(201);
        expect(
          (await freshClient.post(`/api/v1/topics/${std.id}/posts/${a.body.id}/reactions`)).status,
        ).toBe(200);
      }

      // 10 standard questions -> FIRST_QUESTION + QUESTIONS_MASTER
      for (let i = 0; i < 10; i += 1) {
        const fq = await freshClient.post(`/api/v1/topics/${std.id}/posts`, {
          kind: 'QUESTION',
          summary: `FreshQ${i} ${runId}`,
          text: 'Body',
        });
        expect(fq.status).toBe(201);
      }

      const badges = await freshClient.get<{ badges: Array<{ badgeId: string }> }>(
        '/api/v1/users/me/badges',
      );
      expect(badges.status).toBe(200);
      const earnedIds = badges.body.badges.map((b) => b.badgeId);
      expect(earnedIds).toEqual(
        expect.arrayContaining([
          'NEWCOMER',
          'LOVE_GIVER',
          'CHEERGIVER',
          'FIRST_QUESTION',
          'QUESTIONS_MASTER',
        ]),
      );
    } finally {
      await adminClient.delete(`/api/v1/topics/${std.id}`);
      await adminClient.delete(`/api/v1/topics/${live.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
