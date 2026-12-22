import {
  createCategory,
  createEvent,
  createTopic,
  expect,
  futureIso,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 3 — T3-14: Drafts × Submission × Topic Close & Answered Lockout', () => {
  test('T3-14: Private draft isolation, answered question 409 lockout, and closed-topic answer window @m4 @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('t314');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `T314 ${runId}`,
      content: '<p>Drafts</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      acceptAnswersUntil: futureIso(60),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      const qDraft = await nlClient.post<{ id: string }>('/api/v1/drafts', {
        type: 'QUESTION',
        refId: t.id,
        summary: `DraftQ ${runId}`,
        text: 'Draft text',
      });
      expect(qDraft.status).toBe(201);
      expect([403, 404]).toContain((await itClient.get(`/api/v1/drafts/${qDraft.body.id}`)).status);

      const q = await nlClient.post<{ id: string }>(`/api/v1/topics/${t.id}/questions`, {
        summary: `DraftQ ${runId}`,
        text: 'Submitted from draft',
      });
      expect(q.status).toBe(201);
      await nlClient.delete(`/api/v1/drafts/${qDraft.body.id}`);

      expect(
        (
          await nlClient.put(`/api/v1/topics/${t.id}/questions/${q.body.id}`, {
            summary: `EditedQ ${runId}`,
            text: 'Unanswered edit OK',
          })
        ).status,
      ).toBe(200);

      const a = await itClient.post(`/api/v1/topics/${t.id}/questions/${q.body.id}/answers`, {
        text: 'First answer',
      });
      expect(a.status).toBe(201);

      // Answered question cannot be edited/deleted by author or admin (409)
      expect(
        (
          await nlClient.put(`/api/v1/topics/${t.id}/questions/${q.body.id}`, {
            summary: 'Locked',
            text: 'Locked',
          })
        ).status,
      ).toBe(409);
      expect(
        (await adminClient.delete(`/api/v1/topics/${t.id}/questions/${q.body.id}`)).status,
      ).toBe(409);

      // Close topic: new questions blocked (403), subject answer still allowed before acceptAnswersUntil
      await adminClient.post(`/api/v1/topics/${t.id}/close`);
      expect(
        (await nlClient.post(`/api/v1/topics/${t.id}/questions`, { summary: 'No', text: 'No' }))
          .status,
      ).toBe(403);
      expect(
        (
          await itClient.post(`/api/v1/topics/${t.id}/questions/${q.body.id}/answers`, {
            text: 'Follow-up answer while open',
          })
        ).status,
      ).toBe(201);
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
