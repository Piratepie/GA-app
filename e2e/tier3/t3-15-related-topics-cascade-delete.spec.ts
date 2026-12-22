import {
  createCategory,
  createEvent,
  createTopic,
  expect,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 3 — T3-15: Bidirectional Related Topics × Cascade Delete Integrity (Bug #9)', () => {
  test('T3-15: Symmetric related links and zero orphan child rows in Postgres after topic delete @m4 @bug-fix', async ({
    adminClient,
    clientAs,
    dbSecrecy,
  }) => {
    const runId = uniqueRunId('t315');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);

    const t1 = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `T1 ${runId}`,
      content: '<p>1</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const t2 = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `T2 ${runId}`,
      content: '<p>2</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const t3 = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `T3 ${runId}`,
      content: '<p>3</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      expect((await adminClient.post(`/api/v1/topics/${t1.id}/related/${t2.id}`)).status).toBe(201);
      expect((await adminClient.post(`/api/v1/topics/${t1.id}/related/${t3.id}`)).status).toBe(201);

      const relT2 = await nlClient.get<{ related: Array<{ id: string }> }>(
        `/api/v1/topics/${t2.id}/related`,
      );
      expect(relT2.body.related.map((x) => x.id)).toContain(t1.id);

      expect((await adminClient.delete(`/api/v1/topics/${t1.id}/related/${t2.id}`)).status).toBe(
        204,
      );
      expect(
        (await nlClient.get<{ related: Array<{ id: string }> }>(`/api/v1/topics/${t2.id}/related`))
          .body.related,
      ).toEqual([]);

      const q = await nlClient.post<{ id: string }>(`/api/v1/topics/${t1.id}/questions`, {
        summary: `Q ${runId}`,
        text: 'Body',
      });
      await nlClient.post(`/api/v1/topics/${t1.id}/questions/${q.body.id}/upvotes`);
      const a = await itClient.post<{ id: string }>(
        `/api/v1/topics/${t1.id}/questions/${q.body.id}/answers`,
        { text: 'Ans' },
      );
      await nlClient.post(
        `/api/v1/topics/${t1.id}/questions/${q.body.id}/answers/${a.body.id}/claps`,
      );

      await adminClient.delete(`/api/v1/topics/${t1.id}/related/${t3.id}`);
      const del = await adminClient.delete(`/api/v1/topics/${t1.id}`);
      expect([200, 204]).toContain(del.status);

      const orphans = await dbSecrecy.countOrphanedTopicChildren(t1.id, [q.body.id], [a.body.id]);
      expect(orphans.questions).toBe(0);
      expect(orphans.questionUpvotes).toBe(0);
      expect(orphans.answers).toBe(0);
      expect(orphans.answerClaps).toBe(0);
      expect(orphans.relatedTopics).toBe(0);
    } finally {
      await adminClient.delete(`/api/v1/topics/${t2.id}`);
      await adminClient.delete(`/api/v1/topics/${t3.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
