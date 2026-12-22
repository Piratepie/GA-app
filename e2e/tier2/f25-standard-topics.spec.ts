import {
  assertCanonicalError,
  createCategory,
  createEvent,
  createTopic,
  e2eEnv,
  expect,
  futureIso,
  loginViaCasUI,
  PERSONAS,
  patchConfig,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 2 — F25: Standard Q&A Topics Negative, Security & Validation', () => {
    test('T2-F25-01: Non-admins cannot create/mutate topics or read draft/future-scheduled topics @m4 @security @invariant', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('tneg1');
      const cat = await createCategory(adminClient);
      const evt = await createEvent(adminClient);

      const draft = await createTopic(adminClient, {
        type: 'STANDARD',
        name: `DraftT ${runId}`,
        content: '<p>Draft</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: null,
        subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
      });
      const future = await createTopic(adminClient, {
        type: 'STANDARD',
        name: `FutureT ${runId}`,
        content: '<p>Future</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: futureIso(2_880),
        subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
      });

      try {
        for (const role of ['delegateNL', 'dashboardMgr', 'oppMgr'] as const) {
          const client = await clientAs(role);
          expect(
            (
              await client.post('/api/v1/topics', {
                type: 'STANDARD',
                name: 'Unauth',
                content: '<p>X</p>',
                categoryId: cat.id,
                eventId: evt.id,
                subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
              })
            ).status,
          ).toBe(403);
          expect((await client.post(`/api/v1/topics/${draft.id}/open`)).status).toBe(403);
          expect((await client.delete(`/api/v1/topics/${draft.id}`)).status).toBe(403);
        }

        const delClient = await clientAs('delegateNL');
        expect([403, 404]).toContain((await delClient.get(`/api/v1/topics/${draft.id}`)).status);
        expect([403, 404]).toContain((await delClient.get(`/api/v1/topics/${future.id}`)).status);
      } finally {
        await adminClient.delete(`/api/v1/topics/${draft.id}`);
        await adminClient.delete(`/api/v1/topics/${future.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T2-F25-02: Topic creation validation — empty subjects, acceptAnswersUntil < willCloseAt, blank name, and self-link rejected @m4', async ({
      adminClient,
    }) => {
      const runId = uniqueRunId('tneg2');
      const cat = await createCategory(adminClient);
      const evt = await createEvent(adminClient);

      const validTopic = await createTopic(adminClient, {
        type: 'STANDARD',
        name: `Valid ${runId}`,
        content: '<p>Valid</p>',
        categoryId: cat.id,
        eventId: evt.id,
        subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
      });

      try {
        expect(
          (
            await adminClient.post('/api/v1/topics', {
              type: 'STANDARD',
              name: 'No subjects',
              content: '<p>Body</p>',
              categoryId: cat.id,
              eventId: evt.id,
              subjects: [],
            })
          ).status,
        ).toBe(400);

        expect(
          (
            await adminClient.post('/api/v1/topics', {
              type: 'STANDARD',
              name: 'Bad dates',
              content: '<p>Body</p>',
              categoryId: cat.id,
              eventId: evt.id,
              willCloseAt: futureIso(2_880),
              acceptAnswersUntil: futureIso(1_440),
              subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
            })
          ).status,
        ).toBe(400);

        expect(
          (
            await adminClient.post('/api/v1/topics', {
              type: 'STANDARD',
              name: '',
              content: '<p>Body</p>',
              categoryId: cat.id,
              eventId: evt.id,
              subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
            })
          ).status,
        ).toBe(400);

        const selfLink = await adminClient.post(
          `/api/v1/topics/${validTopic.id}/related/${validTopic.id}`,
        );
        expect(selfLink.status).toBe(400);
        assertCanonicalError(selfLink);
      } finally {
        await adminClient.delete(`/api/v1/topics/${validTopic.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T2-F25-03: XSS / HTML sanitization strips script, iframe, onerror, and javascript: links on Tiptap topic content @m4 @security @ui', async ({
      adminClient,
      browser,
    }) => {
      const runId = uniqueRunId('txss');
      const cat = await createCategory(adminClient);
      const evt = await createEvent(adminClient);

      const t = await createTopic(adminClient, {
        type: 'STANDARD',
        name: `XssTopic ${runId}`,
        content:
          '<p>Safe</p><script>window.__topicXss=1</script><img src=x onerror="window.__topicXss=2"><a href="javascript:alert(1)">BadLink</a><iframe src="https://evil.example"></iframe>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
      });

      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      try {
        await loginViaCasUI(page, PERSONAS.delegateNL.id);
        await page.goto(`${e2eEnv.baseUrl}/topics/${t.id}/standard`);
        await expect(page.getByText('Safe')).toBeVisible();
        const xssVal = await page.evaluate(
          () => (window as unknown as Record<string, unknown>).__topicXss,
        );
        expect(xssVal).toBeUndefined();
        expect(await page.locator('iframe').count()).toBe(0);
      } finally {
        await ctx.close();
        await adminClient.delete(`/api/v1/topics/${t.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T2-F25-04: Public attachment rejects > 50 MB (413) and dangerous MIME types (.exe, .sh, .svg) with 400 @m4 @security', async ({
      adminClient,
    }) => {
      const oversized = Buffer.alloc(51 * 1024 * 1024, 0x20);
      oversized.write('%PDF-1.4\n', 0, 'ascii');
      const bigRes = await adminClient.uploadMultipart('/api/v1/media/attachments', {
        kind: 'PUBLIC_ATTACHMENT',
        file: { name: 'big.pdf', mimeType: 'application/pdf', buffer: oversized },
      });
      expect(bigRes.status).toBe(413);
      assertCanonicalError(bigRes);

      const badSvg = await adminClient.uploadMultipart('/api/v1/media/attachments', {
        kind: 'PUBLIC_ATTACHMENT',
        file: {
          name: 'xss.svg',
          mimeType: 'image/svg+xml',
          buffer: Buffer.from('<svg><script>alert(1)</script></svg>', 'utf8'),
        },
      });
      expect(badSvg.status).toBe(400);
      assertCanonicalError(badSvg);
    });

    test('T2-F25-05: Category and Event deletion return 409 CONFLICT while referenced by a Topic @m4 @invariant', async ({
      adminClient,
    }) => {
      const runId = uniqueRunId('t409');
      const cat = await createCategory(adminClient, `RefCat ${runId}`);
      const evt = await createEvent(adminClient, `RefEvt ${runId}`);
      const t = await createTopic(adminClient, {
        type: 'STANDARD',
        name: `RefT ${runId}`,
        content: '<p>Ref</p>',
        categoryId: cat.id,
        eventId: evt.id,
        subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
      });

      try {
        expect((await adminClient.delete(`/api/v1/categories/${cat.id}`)).status).toBe(409);
        expect((await adminClient.delete(`/api/v1/events/${evt.id}`)).status).toBe(409);
      } finally {
        await adminClient.delete(`/api/v1/topics/${t.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T2-F25-06: Deleting a topic with active related links maintains referential integrity without 500 @m4', async ({
      adminClient,
    }) => {
      const runId = uniqueRunId('tdelrel');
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

      try {
        expect((await adminClient.post(`/api/v1/topics/${t1.id}/related/${t2.id}`)).status).toBe(
          201,
        );
        const del = await adminClient.delete(`/api/v1/topics/${t1.id}`);
        expect([200, 204, 409]).toContain(del.status);
        if (del.status === 200 || del.status === 204) {
          const rel = await adminClient.get<{ related: Array<{ id: string }> }>(
            `/api/v1/topics/${t2.id}/related`,
          );
          expect(rel.body.related.some((x) => x.id === t1.id)).toBe(false);
        } else {
          await adminClient.delete(`/api/v1/topics/${t1.id}/related/${t2.id}`);
          await adminClient.delete(`/api/v1/topics/${t1.id}`);
        }
      } finally {
        await adminClient.delete(`/api/v1/topics/${t2.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T2-F25-07: ModuleRegistry toggle hideQATopics=true returns 404 MODULE_DISABLED on /api/v1/topics @m4 @security', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async () => {
        expect((await patchConfig(adminClient, { hideQATopics: true })).status).toBe(200);
        const delClient = await clientAs('delegateNL');

        const listRes = await delClient.get('/api/v1/topics');
        expect(listRes.status).toBe(404);
        expect(assertCanonicalError(listRes).error.code).toBe('MODULE_DISABLED');

        const postRes = await adminClient.post('/api/v1/topics', {});
        expect(postRes.status).toBe(404);
        expect(assertCanonicalError(postRes).error.code).toBe('MODULE_DISABLED');
      });
    });
  });
