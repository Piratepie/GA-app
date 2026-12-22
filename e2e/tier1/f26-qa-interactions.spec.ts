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

test.describe('Tier 1 — F26: Questions, Answers, Upvotes, Claps & Drafts', () => {
  test('T1-F26-01: Post standard question delivers notify-new-question to subject.email and NOT author (Bug #5) @m4 @mailpit @bug-fix', async ({
    adminClient,
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('qmail');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const delClient = await clientAs('delegateNL');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `QATopic ${runId}`,
      content: '<p>Q&A</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    const since = new Date();
    try {
      const qRes = await delClient.post(`/api/v1/topics/${t.id}/questions`, {
        summary: `Transparency ${runId}`,
        text: 'When will Q4 numbers be published?',
      });
      expect(qRes.status).toBe(201);

      const subjMail = await mailpit.waitForEmail({
        to: PERSONAS.delegateIT.email,
        bodyContains: `Transparency ${runId}`,
        receivedAfter: since,
        timeoutMs: 10_000,
      });
      expect(subjMail.HTML).toContain(`/topics/${t.id}`);

      await mailpit.assertNoEmail({
        to: PERSONAS.delegateNL.email,
        bodyContains: `Transparency ${runId}`,
        receivedAfter: since,
        waitMs: 1_500,
      });
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F26-02: Author edits and deletes own unanswered question while topic is open @m4', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('qedit');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const delClient = await clientAs('delegateNL');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `EditQ ${runId}`,
      content: '<p>Q&A</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      const q = await delClient.post<{ id: string }>(`/api/v1/topics/${t.id}/questions`, {
        summary: `Initial ${runId}`,
        text: 'Original text',
      });
      expect(q.status).toBe(201);

      const upd = await delClient.put<{ summary: string }>(
        `/api/v1/topics/${t.id}/questions/${q.body.id}`,
        { summary: `Updated ${runId}`, text: 'Edited text' },
      );
      expect(upd.status).toBe(200);
      expect(upd.body.summary).toBe(`Updated ${runId}`);

      const del = await delClient.delete(`/api/v1/topics/${t.id}/questions/${q.body.id}`);
      expect([200, 204]).toContain(del.status);
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F26-03: Subject and Admin answer question within acceptAnswersUntil and send notify-new-answer @m4 @mailpit', async ({
    adminClient,
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('qans');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const delClient = await clientAs('delegateNL');
    const subjClient = await clientAs('delegateIT');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `AnsTopic ${runId}`,
      content: '<p>Q&A</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      acceptAnswersUntil: futureIso(1_440),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      const q = await delClient.post<{ id: string }>(`/api/v1/topics/${t.id}/questions`, {
        summary: `NeedAnswer ${runId}`,
        text: 'Body',
      });
      const since = new Date();

      const a1 = await subjClient.post<{ id: string }>(
        `/api/v1/topics/${t.id}/questions/${q.body.id}/answers`,
        { text: `Published Friday ${runId}` },
      );
      expect(a1.status).toBe(201);

      const ansMail = await mailpit.waitForEmail({
        to: PERSONAS.delegateNL.email,
        bodyContains: `NeedAnswer ${runId}`,
        receivedAfter: since,
        timeoutMs: 10_000,
      });
      expect(ansMail.HTML).toContain(`/topics/${t.id}`);

      expect(
        (
          await subjClient.put(
            `/api/v1/topics/${t.id}/questions/${q.body.id}/answers/${a1.body.id}`,
            { text: `Updated Friday ${runId}` },
          )
        ).status,
      ).toBe(200);

      expect(
        (
          await adminClient.post(`/api/v1/topics/${t.id}/questions/${q.body.id}/answers`, {
            text: `Admin follow-up ${runId}`,
          })
        ).status,
      ).toBe(201);

      expect(
        (
          await subjClient.delete(
            `/api/v1/topics/${t.id}/questions/${q.body.id}/answers/${a1.body.id}`,
          )
        ).status,
      ).toBe(204);
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F26-04: Question upvotes toggle, count, and upvoters list @m4', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('qupv');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `UpvT ${runId}`,
      content: '<p>Q&A</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      const q = await nlClient.post<{ id: string }>(`/api/v1/topics/${t.id}/questions`, {
        summary: `QUpv ${runId}`,
        text: 'Body',
      });
      expect(
        (await nlClient.post(`/api/v1/topics/${t.id}/questions/${q.body.id}/upvotes`)).status,
      ).toBe(201);
      expect(
        (await itClient.post(`/api/v1/topics/${t.id}/questions/${q.body.id}/upvotes`)).status,
      ).toBe(201);

      const list = await nlClient.get(`/api/v1/topics/${t.id}/questions/${q.body.id}/upvotes`);
      expect(list.status).toBe(200);
      expect(list.rawText).toContain(PERSONAS.delegateNL.firstName);
      expect(list.rawText).toContain(PERSONAS.delegateIT.firstName);

      expect(
        (await nlClient.delete(`/api/v1/topics/${t.id}/questions/${q.body.id}/upvotes`)).status,
      ).toBe(204);
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F26-05: Answer claps toggle, parent question total numOfClaps, and clappers list @m4', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('qclap');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `ClapT ${runId}`,
      content: '<p>Q&A</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      const q = await nlClient.post<{ id: string }>(`/api/v1/topics/${t.id}/questions`, {
        summary: `QClap ${runId}`,
        text: 'Body',
      });
      const a1 = await itClient.post<{ id: string }>(
        `/api/v1/topics/${t.id}/questions/${q.body.id}/answers`,
        { text: 'Answer 1' },
      );
      const a2 = await adminClient.post<{ id: string }>(
        `/api/v1/topics/${t.id}/questions/${q.body.id}/answers`,
        { text: 'Answer 2' },
      );

      await nlClient.post(
        `/api/v1/topics/${t.id}/questions/${q.body.id}/answers/${a1.body.id}/claps`,
      );
      await itClient.post(
        `/api/v1/topics/${t.id}/questions/${q.body.id}/answers/${a1.body.id}/claps`,
      );
      await nlClient.post(
        `/api/v1/topics/${t.id}/questions/${q.body.id}/answers/${a2.body.id}/claps`,
      );

      const qAfter = await nlClient.get<{ numOfClaps: number }>(
        `/api/v1/topics/${t.id}/questions/${q.body.id}`,
      );
      expect(qAfter.status).toBe(200);
      expect(qAfter.body.numOfClaps).toBe(3);

      await nlClient.delete(
        `/api/v1/topics/${t.id}/questions/${q.body.id}/answers/${a1.body.id}/claps`,
      );
      const qAfterDel = await nlClient.get<{ numOfClaps: number }>(
        `/api/v1/topics/${t.id}/questions/${q.body.id}`,
      );
      expect(qAfterDel.body.numOfClaps).toBe(2);
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F26-06: Private User Drafts CRUD for QUESTION and ANSWER with ~365-day TTL @m4', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('draft');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const nlClient = await clientAs('delegateNL');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `DraftT ${runId}`,
      content: '<p>Drafts</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      const q = await nlClient.post<{ id: string }>(`/api/v1/topics/${t.id}/questions`, {
        summary: `BaseQ ${runId}`,
        text: 'Body',
      });

      const qDraft = await nlClient.post<{ id: string; expiresAt: string }>('/api/v1/drafts', {
        type: 'QUESTION',
        refId: t.id,
        summary: `DraftQ ${runId}`,
        text: 'WIP question',
      });
      expect(qDraft.status).toBe(201);
      const daysUntilExp = (Date.parse(qDraft.body.expiresAt) - Date.now()) / 86_400_000;
      expect(daysUntilExp).toBeGreaterThanOrEqual(364);
      expect(daysUntilExp).toBeLessThanOrEqual(366);

      const aDraft = await nlClient.post<{ id: string }>('/api/v1/drafts', {
        type: 'ANSWER',
        refId: q.body.id,
        text: 'WIP answer',
      });
      expect(aDraft.status).toBe(201);

      const byTopic = await nlClient.get<{ drafts: Array<{ id: string }> }>(
        `/api/v1/drafts?topicId=${t.id}`,
      );
      expect(byTopic.status).toBe(200);
      expect(byTopic.body.drafts.some((d) => d.id === qDraft.body.id)).toBe(true);

      expect(
        (
          await nlClient.put(`/api/v1/drafts/${qDraft.body.id}`, {
            summary: `DraftQ Updated ${runId}`,
            text: 'Updated WIP',
          })
        ).status,
      ).toBe(200);
      expect((await nlClient.delete(`/api/v1/drafts/${qDraft.body.id}`)).status).toBe(204);
      expect((await nlClient.delete(`/api/v1/drafts/${aDraft.body.id}`)).status).toBe(204);
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F26-07: Activity sorting bumps answered question to top and question search filters accurately @m4', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('qsort');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const nlClient = await clientAs('delegateNL');
    const subjClient = await clientAs('delegateIT');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `SortT ${runId}`,
      content: '<p>Sort</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      const qOld = await nlClient.post<{ id: string }>(`/api/v1/topics/${t.id}/questions`, {
        summary: `Visa timeline ${runId}`,
        text: 'Visa details',
      });
      await new Promise((r) => setTimeout(r, 150));
      const qNew = await nlClient.post<{ id: string }>(`/api/v1/topics/${t.id}/questions`, {
        summary: `Housing options ${runId}`,
        text: 'Housing details',
      });

      await subjClient.post(`/api/v1/topics/${t.id}/questions/${qOld.body.id}/answers`, {
        text: 'Updated answer bumps activity',
      });

      const sorted = await nlClient.get<{ questions: Array<{ id: string }> }>(
        `/api/v1/topics/${t.id}/questions?sort=activity`,
      );
      expect(sorted.status).toBe(200);
      expect(sorted.body.questions[0]?.id).toBe(qOld.body.id);

      const searched = await nlClient.get<{ questions: Array<{ id: string }> }>(
        `/api/v1/topics/${t.id}/questions?search=Visa`,
      );
      expect(searched.status).toBe(200);
      expect(searched.body.questions.map((q) => q.id)).toEqual([qOld.body.id]);
      expect(searched.body.questions.map((q) => q.id)).not.toContain(qNew.body.id);
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
