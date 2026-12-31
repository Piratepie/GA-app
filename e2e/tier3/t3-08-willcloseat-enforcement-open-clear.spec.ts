import type { OpportunityDto, TopicDto } from '../fixtures/index.js';
import {
  createCategory,
  createEvent,
  createOpportunity,
  createTopic,
  expect,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 3 — T3-08: willCloseAt Request-Time Enforcement × POST /open Clearing Past willCloseAt (Bug #22)', () => {
  test('T3-08: Request-time willCloseAt blocks Standard Q&A, Live Wall (signed/anon), and Opportunity; POST /open clears willCloseAt @m4 @invariant @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('t308');
    const delClient = await clientAs('delegateNL');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const closeAt = new Date(Date.now() + 3_000).toISOString();

    const s1 = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `S308 ${runId}`,
      content: '<p>S</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      willCloseAt: closeAt,
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const l1 = await createTopic(adminClient, {
      type: 'LIVE',
      name: `L308 ${runId}`,
      content: '<p>L</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      mustBeSigned: false,
      appreciations: true,
    });
    await adminClient.post(`/api/v1/topics/${l1.id}/open`);
    await adminClient.put(`/api/v1/topics/${l1.id}`, {
      name: l1.name,
      content: l1.content,
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      willCloseAt: closeAt,
      mustBeSigned: false,
      appreciations: true,
    });

    const o1 = await createOpportunity(adminClient, {
      name: `O308 ${runId}`,
      content: '<p>O</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
      willCloseAt: closeAt,
    });

    try {
      await new Promise((r) => setTimeout(r, 3_600));

      expect(
        (
          await delClient.post(`/api/v1/topics/${s1.id}/posts`, {
            kind: 'QUESTION',
            summary: 'Late',
            text: 'Late',
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await delClient.post(`/api/v1/topics/${l1.id}/posts`, {
            kind: 'QUESTION',
            summary: 'Late',
            text: 'Late',
            anonymous: false,
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await delClient.post(`/api/v1/topics/${l1.id}/posts`, {
            kind: 'APPRECIATION',
            text: 'Late anon',
            anonymous: true,
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await delClient.post(`/api/v1/opportunities/${o1.id}/applications`, {
            motivation: 'Late',
          })
        ).status,
      ).toBe(403);

      const sOpen = await adminClient.post<TopicDto>(`/api/v1/topics/${s1.id}/open`);
      const lOpen = await adminClient.post<TopicDto>(`/api/v1/topics/${l1.id}/open`);
      const oOpen = await adminClient.post<OpportunityDto>(`/api/v1/opportunities/${o1.id}/open`);
      expect(sOpen.body.closedAt).toBeNull();
      expect(sOpen.body.willCloseAt).toBeNull();
      expect(lOpen.body.closedAt).toBeNull();
      expect(lOpen.body.willCloseAt).toBeNull();
      expect(oOpen.body.closedAt).toBeNull();
      expect(oOpen.body.willCloseAt).toBeNull();

      expect(
        (
          await delClient.post(`/api/v1/topics/${s1.id}/posts`, {
            kind: 'QUESTION',
            summary: `Open ${runId}`,
            text: 'Now open',
          })
        ).status,
      ).toBe(201);
      expect(
        (
          await delClient.post(`/api/v1/topics/${l1.id}/posts`, {
            kind: 'QUESTION',
            summary: `OpenL ${runId}`,
            text: 'Now open',
            anonymous: false,
          })
        ).status,
      ).toBe(201);
      expect(
        (
          await delClient.post(`/api/v1/opportunities/${o1.id}/applications`, {
            motivation: `OpenO ${runId}`,
          })
        ).status,
      ).toBe(201);
    } finally {
      await adminClient.delete(`/api/v1/topics/${s1.id}`);
      await adminClient.delete(`/api/v1/topics/${l1.id}`);
      await adminClient.delete(`/api/v1/opportunities/${o1.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
