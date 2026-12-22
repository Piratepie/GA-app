import type { TopicDto } from '../fixtures/index.js';
import {
  createCategory,
  createEvent,
  createPdfBuffer,
  createTopic,
  expect,
  futureIso,
  PERSONAS,
  parseXlsxBuffer,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F25: Standard Q&A Topics, Search, Lifecycle & Export', () => {
  test('T1-F25-01: Create STANDARD topic with Tiptap HTML, 3 subjects, public PDF attachment, and RISING_STAR badge @m4', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('std1');
    const cat = await createCategory(adminClient, `SCat ${runId}`);
    const evt = await createEvent(adminClient, `SEvt ${runId}`);
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');

    const pdfBuf = createPdfBuffer(`Topic PDF ${runId}`);
    const upload = await adminClient.uploadMultipart<{ id: string; url: string }>(
      '/api/v1/media/attachments',
      {
        kind: 'PUBLIC_ATTACHMENT',
        file: { name: 'agenda.pdf', mimeType: 'application/pdf', buffer: pdfBuf },
      },
    );
    expect(upload.status).toBe(201);

    const topic = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `Standard ${runId}`,
      content: '<h2>Agenda</h2><p><strong>Important</strong></p><ul><li>Item 1</li></ul>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [
        { type: 'USER', userId: PERSONAS.delegateIT.id },
        { type: 'SECTION', name: 'ESN Utrecht' },
        { type: 'COUNTRY', name: 'Italy' },
      ],
      attachments: [{ mediaFileId: upload.body.id, label: 'Agenda PDF' }],
    });

    try {
      const dl = await nlClient.downloadBinary(upload.body.url);
      expect(dl.status).toBe(200);
      expect(dl.buffer.equals(pdfBuf)).toBe(true);

      const badges = await itClient.get<{ badges: Array<{ badgeId: string }> }>(
        '/api/v1/users/me/badges',
      );
      expect(badges.status).toBe(200);
      expect(badges.body.badges.some((b) => b.badgeId === 'RISING_STAR')).toBe(true);
    } finally {
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F25-02: Server-side tsvector FTS, multi-filter, sort, and pagination (Bug #10) @m4 @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('fts');
    const catA = await createCategory(adminClient, `CatA ${runId}`);
    const evtA = await createEvent(adminClient, `EvtA ${runId}`);
    const delClient = await clientAs('delegateNL');

    const createdIds: string[] = [];
    try {
      for (let i = 0; i < 12; i += 1) {
        const t = await createTopic(adminClient, {
          type: 'STANDARD',
          name: i === 0 ? `Sustainability Plan ${runId}` : `Topic ${i} ${runId}`,
          content: i === 0 ? '<p>Environmental sustainability roadmap</p>' : `<p>Item ${i}</p>`,
          categoryId: catA.id,
          eventId: evtA.id,
          publishedSince: new Date().toISOString(),
          subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
        });
        createdIds.push(t.id);
      }

      const p1 = await delClient.get<{
        topics: TopicDto[];
        page: number;
        pageSize: number;
        total: number;
      }>(`/api/v1/topics?categoryId=${catA.id}&eventId=${evtA.id}&page=1&pageSize=5`);
      expect(p1.status).toBe(200);
      expect(p1.body.topics).toHaveLength(5);
      expect(p1.body.total).toBeGreaterThanOrEqual(12);

      const p2 = await delClient.get<{ topics: TopicDto[] }>(
        `/api/v1/topics?categoryId=${catA.id}&eventId=${evtA.id}&page=2&pageSize=5`,
      );
      expect(p2.status).toBe(200);
      const p1Ids = new Set(p1.body.topics.map((t) => t.id));
      expect(p2.body.topics.every((t) => !p1Ids.has(t.id))).toBe(true);

      // English FTS stemming: 'sustainable' matches 'sustainability'
      const fts = await delClient.get<{ topics: TopicDto[] }>(
        `/api/v1/topics?search=sustainable&categoryId=${catA.id}`,
      );
      expect(fts.status).toBe(200);
      expect(fts.body.topics.some((t) => t.id === createdIds[0])).toBe(true);
    } finally {
      for (const id of createdIds) {
        await adminClient.delete(`/api/v1/topics/${id}`);
      }
      await adminClient.delete(`/api/v1/categories/${catA.id}`);
      await adminClient.delete(`/api/v1/events/${evtA.id}`);
    }
  });

  test('T1-F25-03: Bidirectional related_topics link and reverse-direction unlink @m4', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('relt');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const delClient = await clientAs('delegateNL');

    const tA = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `RelA ${runId}`,
      content: '<p>A</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const tB = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `RelB ${runId}`,
      content: '<p>B</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      expect((await adminClient.post(`/api/v1/topics/${tA.id}/related/${tB.id}`)).status).toBe(201);

      const fromA = await delClient.get<{ related: TopicDto[] }>(`/api/v1/topics/${tA.id}/related`);
      const fromB = await delClient.get<{ related: TopicDto[] }>(`/api/v1/topics/${tB.id}/related`);
      expect(fromA.body.related.some((t) => t.id === tB.id)).toBe(true);
      expect(fromB.body.related.some((t) => t.id === tA.id)).toBe(true);

      expect((await adminClient.delete(`/api/v1/topics/${tB.id}/related/${tA.id}`)).status).toBe(
        204,
      );
      expect(
        (await delClient.get<{ related: TopicDto[] }>(`/api/v1/topics/${tA.id}/related`)).body
          .related,
      ).toEqual([]);
      expect(
        (await delClient.get<{ related: TopicDto[] }>(`/api/v1/topics/${tB.id}/related`)).body
          .related,
      ).toEqual([]);
    } finally {
      await adminClient.delete(`/api/v1/topics/${tA.id}`);
      await adminClient.delete(`/api/v1/topics/${tB.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F25-04: Full Standard Topic lifecycle — draft -> publish -> close -> open -> archive -> unarchive -> duplicate @m4', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('stlc');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const delClient = await clientAs('delegateNL');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `Life ${runId}`,
      content: '<p>Body</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: null,
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    let dupId: string | undefined;
    try {
      const hidden = await delClient.get<{ topics: TopicDto[] }>('/api/v1/topics');
      expect(hidden.body.topics.some((x) => x.id === t.id)).toBe(false);

      expect(
        (
          await adminClient.put(`/api/v1/topics/${t.id}`, {
            name: t.name,
            content: t.content,
            categoryId: cat.id,
            eventId: evt.id,
            publishedSince: new Date().toISOString(),
            subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
          })
        ).status,
      ).toBe(200);

      expect(
        (await adminClient.post<TopicDto>(`/api/v1/topics/${t.id}/close`)).body.closedAt,
      ).not.toBeNull();
      expect(
        (await adminClient.post<TopicDto>(`/api/v1/topics/${t.id}/open`)).body.closedAt,
      ).toBeNull();

      const arch = await adminClient.post<TopicDto>(`/api/v1/topics/${t.id}/archive`);
      expect(arch.status).toBe(200);
      expect(arch.body.archivedAt).not.toBeNull();
      expect(arch.body.closedAt).not.toBeNull();

      const unarch = await adminClient.post<TopicDto>(`/api/v1/topics/${t.id}/unarchive`);
      expect(unarch.status).toBe(200);
      expect(unarch.body.archivedAt).toBeNull();

      const dup = await adminClient.post<TopicDto>(`/api/v1/topics/${t.id}/duplicate`);
      expect(dup.status).toBe(201);
      dupId = dup.body.id;
      expect(dup.body.publishedSince).toBeNull();
      expect(dup.body.numOfQuestions ?? 0).toBe(0);
    } finally {
      if (dupId) await adminClient.delete(`/api/v1/topics/${dupId}`);
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F25-05: willCloseAt request-time enforcement and POST /open clears past willCloseAt (Bug #22 + Invariant #7) @m4 @bug-fix @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('bug22t');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const delClient = await clientAs('delegateNL');

    const willCloseAt = new Date(Date.now() + 2_500).toISOString();
    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `AutoClose ${runId}`,
      content: '<p>Body</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      willCloseAt,
      acceptAnswersUntil: futureIso(60),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      await new Promise((r) => setTimeout(r, 3_200));

      const blocked = await delClient.post(`/api/v1/topics/${t.id}/questions`, {
        summary: 'Too late',
        text: 'Closed by willCloseAt',
      });
      expect(blocked.status).toBe(403);

      const reopened = await adminClient.post<TopicDto>(`/api/v1/topics/${t.id}/open`);
      expect(reopened.status).toBe(200);
      expect(reopened.body.closedAt).toBeNull();
      expect(reopened.body.willCloseAt).toBeNull();

      const allowed = await delClient.post(`/api/v1/topics/${t.id}/questions`, {
        summary: `Reopened ${runId}`,
        text: 'Now open',
      });
      expect(allowed.status).toBe(201);
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F25-06: Cascade delete removes topic, questions, answers, upvotes, and claps with 0 orphans (Bug #9) @m4 @bug-fix', async ({
    adminClient,
    clientAs,
    dbSecrecy,
  }) => {
    const runId = uniqueRunId('bug9');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const delClient = await clientAs('delegateNL');
    const subjClient = await clientAs('delegateIT');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `Cascade ${runId}`,
      content: '<p>Delete me</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      const q = await delClient.post<{ id: string }>(`/api/v1/topics/${t.id}/questions`, {
        summary: `Q ${runId}`,
        text: 'Question',
      });
      expect(q.status).toBe(201);
      await delClient.post(`/api/v1/topics/${t.id}/questions/${q.body.id}/upvotes`);

      const a = await subjClient.post<{ id: string }>(
        `/api/v1/topics/${t.id}/questions/${q.body.id}/answers`,
        { text: 'Answer' },
      );
      expect(a.status).toBe(201);
      await delClient.post(
        `/api/v1/topics/${t.id}/questions/${q.body.id}/answers/${a.body.id}/claps`,
      );

      const delRes = await adminClient.delete(`/api/v1/topics/${t.id}`);
      expect([200, 204]).toContain(delRes.status);
      expect((await adminClient.get(`/api/v1/topics/${t.id}`)).status).toBe(404);

      const orphans = await dbSecrecy.countOrphanedTopicChildren(t.id, [q.body.id], [a.body.id]);
      expect(orphans).toEqual({
        questions: 0,
        questionUpvotes: 0,
        answers: 0,
        answerClaps: 0,
        liveMessages: 0,
        liveMessageUpvotes: 0,
        topicSubjects: 0,
        topicAttachments: 0,
        relatedTopics: 0,
        userDrafts: 0,
      });
    } finally {
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F25-07: Standard Topic Q&A .xlsx export parses cleanly with questions, upvotes, answers, and claps @m4 @excel', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('qaexp');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const delClient = await clientAs('delegateNL');
    const subjClient = await clientAs('delegateIT');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `ExportQA ${runId}`,
      content: '<p>Export</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      const q = await delClient.post<{ id: string }>(`/api/v1/topics/${t.id}/questions`, {
        summary: `ExportQSummary ${runId}`,
        text: 'Export Q body',
      });
      await subjClient.post(`/api/v1/topics/${t.id}/questions/${q.body.id}/answers`, {
        text: `ExportAnswer ${runId}`,
      });

      const dl = await adminClient.downloadBinary(`/api/v1/topics/${t.id}/export`);
      expect(dl.status).toBe(200);
      expect(dl.headers['content-type'] ?? '').toContain('spreadsheetml.sheet');
      const wb = await parseXlsxBuffer(dl.buffer);
      const serialized = JSON.stringify(wb.sheets);
      expect(serialized).toContain(`ExportQSummary ${runId}`);
      expect(serialized).toContain(`ExportAnswer ${runId}`);
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
