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
  pastIso,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 2 — F26: Q&A Interactions Negative, Security & Concurrency', () => {
  test('T2-F26-01: Answered question cannot be edited or deleted by author OR admin until answers deleted (409) @m4', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('qneg1');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const nlClient = await clientAs('delegateNL');
    const subjClient = await clientAs('delegateIT');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `AnsLock ${runId}`,
      content: '<p>Lock</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      const q = await nlClient.post<{ id: string }>(`/api/v1/topics/${t.id}/questions`, {
        summary: `LockedQ ${runId}`,
        text: 'Body',
      });
      const a = await subjClient.post<{ id: string }>(
        `/api/v1/topics/${t.id}/questions/${q.body.id}/answers`,
        { text: 'Answer' },
      );

      for (const client of [nlClient, adminClient]) {
        expect(
          (
            await client.put(`/api/v1/topics/${t.id}/questions/${q.body.id}`, {
              summary: 'Edit',
              text: 'Edit',
            })
          ).status,
        ).toBe(409);
        expect((await client.delete(`/api/v1/topics/${t.id}/questions/${q.body.id}`)).status).toBe(
          409,
        );
      }

      expect(
        (
          await adminClient.delete(
            `/api/v1/topics/${t.id}/questions/${q.body.id}/answers/${a.body.id}`,
          )
        ).status,
      ).toBe(204);
      expect([200, 204]).toContain(
        (await nlClient.delete(`/api/v1/topics/${t.id}/questions/${q.body.id}`)).status,
      );
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F26-02: Invariant #7 — Closed topic blocks questions while acceptAnswersUntil still permits answers @m4 @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('qneg2');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const nlClient = await clientAs('delegateNL');
    const subjClient = await clientAs('delegateIT');

    const t1 = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `AnsOpen ${runId}`,
      content: '<p>T1</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      acceptAnswersUntil: futureIso(60),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const q1 = await nlClient.post<{ id: string }>(`/api/v1/topics/${t1.id}/questions`, {
      summary: 'Q1',
      text: 'Body',
    });
    await adminClient.post(`/api/v1/topics/${t1.id}/close`);

    const t2 = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `BothClosed ${runId}`,
      content: '<p>T2</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const q2 = await nlClient.post<{ id: string }>(`/api/v1/topics/${t2.id}/questions`, {
      summary: 'Q2',
      text: 'Body',
    });
    await adminClient.put(`/api/v1/topics/${t2.id}`, {
      name: t2.name,
      content: t2.content,
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      willCloseAt: pastIso(120),
      acceptAnswersUntil: pastIso(5),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      // T1: questions blocked, answers STILL open!
      expect(
        (
          await nlClient.post(`/api/v1/topics/${t1.id}/questions`, {
            summary: 'Closed',
            text: 'No',
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await subjClient.post(`/api/v1/topics/${t1.id}/questions/${q1.body.id}/answers`, {
            text: 'Still allowed!',
          })
        ).status,
      ).toBe(201);

      // T2: answers window expired -> 403
      expect(
        (
          await subjClient.post(`/api/v1/topics/${t2.id}/questions/${q2.body.id}/answers`, {
            text: 'Too late',
          })
        ).status,
      ).toBe(403);
    } finally {
      await adminClient.delete(`/api/v1/topics/${t1.id}`);
      await adminClient.delete(`/api/v1/topics/${t2.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F26-03: Invariant #8 — Banned user and non-matching ESN roles blocked on Standard Q&A @m4 @security @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('qneg3');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const bannedClient = await clientAs('bannedUser');
    const localClient = await clientAs('delegateNL');
    const natClient = await clientAs('dashboardMgr');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `RoleQA ${runId}`,
      content: '<p>Role QA</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      rolesAbleToInteract: ['NATIONAL_BOARD'],
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      const q = await natClient.post<{ id: string }>(`/api/v1/topics/${t.id}/questions`, {
        summary: `Allowed ${runId}`,
        text: 'Allowed',
      });
      expect(q.status).toBe(201);

      const a = await adminClient.post<{ id: string }>(
        `/api/v1/topics/${t.id}/questions/${q.body.id}/answers`,
        { text: 'Ans' },
      );

      expect(
        (
          await bannedClient.post(`/api/v1/topics/${t.id}/questions`, {
            summary: 'Ban',
            text: 'Ban',
          })
        ).status,
      ).toBe(403);
      expect(
        (await bannedClient.post(`/api/v1/topics/${t.id}/questions/${q.body.id}/upvotes`)).status,
      ).toBe(403);
      expect(
        (
          await bannedClient.post(
            `/api/v1/topics/${t.id}/questions/${q.body.id}/answers/${a.body.id}/claps`,
          )
        ).status,
      ).toBe(403);

      expect(
        (
          await localClient.post(`/api/v1/topics/${t.id}/questions`, {
            summary: 'Wrong role',
            text: 'Denied',
          })
        ).status,
      ).toBe(403);
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F26-04: Non-subject non-admin users cannot post, edit, or delete answers (403) @m4 @security', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('qneg4');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const nlClient = await clientAs('delegateNL');
    const subjClient = await clientAs('delegateIT');
    const dashClient = await clientAs('dashboardMgr');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `AnsACL ${runId}`,
      content: '<p>ACL</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      const q = await nlClient.post<{ id: string }>(`/api/v1/topics/${t.id}/questions`, {
        summary: 'Q',
        text: 'Body',
      });
      const a = await subjClient.post<{ id: string }>(
        `/api/v1/topics/${t.id}/questions/${q.body.id}/answers`,
        { text: 'Official answer' },
      );

      for (const client of [nlClient, dashClient]) {
        expect(
          (
            await client.post(`/api/v1/topics/${t.id}/questions/${q.body.id}/answers`, {
              text: 'Unauthorized answer',
            })
          ).status,
        ).toBe(403);
        expect(
          (
            await client.put(`/api/v1/topics/${t.id}/questions/${q.body.id}/answers/${a.body.id}`, {
              text: 'Tamper',
            })
          ).status,
        ).toBe(403);
        expect(
          (
            await client.delete(
              `/api/v1/topics/${t.id}/questions/${q.body.id}/answers/${a.body.id}`,
            )
          ).status,
        ).toBe(403);
      }
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F26-05: Question/Answer validation boundaries and XSS neutralization @m4 @security @ui', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('qneg5');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const nlClient = await clientAs('delegateNL');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `QAXss ${runId}`,
      content: '<p>QA</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      expect(
        (
          await nlClient.post(`/api/v1/topics/${t.id}/questions`, {
            summary: 'x'.repeat(101),
            text: 'Body',
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await nlClient.post(`/api/v1/topics/${t.id}/questions`, {
            summary: '',
            text: 'Body',
          })
        ).status,
      ).toBe(400);
      const ok100 = await nlClient.post<{ id: string }>(`/api/v1/topics/${t.id}/questions`, {
        summary: 'x'.repeat(100),
        text: 'Body',
      });
      expect(ok100.status).toBe(201);

      expect(
        (
          await adminClient.post(`/api/v1/topics/${t.id}/questions/${ok100.body.id}/answers`, {
            text: '',
          })
        ).status,
      ).toBe(400);

      const xssPost = await nlClient.post(`/api/v1/topics/${t.id}/questions`, {
        summary: '<script>window.__qaXss=1</script>',
        text: '<svg onload="window.__qaXss=2"></svg>',
      });
      expect(xssPost.status).toBe(201);

      await loginViaCasUI(page, PERSONAS.delegateIT.id);
      await page.goto(`${e2eEnv.baseUrl}/topics/${t.id}/standard`);
      await expect(page.getByText('x'.repeat(100))).toBeVisible();
      expect(
        await page.evaluate(() => (window as unknown as Record<string, unknown>).__qaXss),
      ).toBeUndefined();
    } finally {
      await ctx.close();
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F26-06: Bug #5 — Subject without email skipped gracefully; author never mistakenly emailed @m4 @mailpit @bug-fix', async ({
    adminClient,
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('qneg6');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const nlClient = await clientAs('delegateNL');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `NoMailSubj ${runId}`,
      content: '<p>QA</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [
        { type: 'SECTION', name: 'ESN NoEmail', email: null },
        { type: 'USER', userId: PERSONAS.delegateIT.id },
      ],
    });

    const since = new Date();
    try {
      const q = await nlClient.post(`/api/v1/topics/${t.id}/questions`, {
        summary: `SkipNull ${runId}`,
        text: 'Body',
      });
      expect(q.status).toBe(201);

      await mailpit.waitForEmail({
        to: PERSONAS.delegateIT.email,
        bodyContains: `SkipNull ${runId}`,
        receivedAfter: since,
        timeoutMs: 10_000,
      });
      await mailpit.assertNoEmail({
        to: PERSONAS.delegateNL.email,
        bodyContains: `SkipNull ${runId}`,
        receivedAfter: since,
        waitMs: 1_500,
      });
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F26-07: Bug #10 — Concurrent upvotes and claps maintain exact atomic counts without duplicates @m4 @concurrency @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('qneg7');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');
    const deClient = await clientAs('restrictedUser');
    const scrutClient = await clientAs('scrutineer');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `ConcQA ${runId}`,
      content: '<p>Conc</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      const q = await nlClient.post<{ id: string }>(`/api/v1/topics/${t.id}/questions`, {
        summary: `ConcQ ${runId}`,
        text: 'Body',
      });
      const a = await itClient.post<{ id: string }>(
        `/api/v1/topics/${t.id}/questions/${q.body.id}/answers`,
        { text: 'Ans' },
      );

      const upvResponses = await Promise.all(
        Array.from({ length: 10 }, () =>
          nlClient.post(`/api/v1/topics/${t.id}/questions/${q.body.id}/upvotes`),
        ),
      );
      expect(upvResponses.every((r) => r.status < 500)).toBe(true);

      const clapResponses = await Promise.all(
        [adminClient, nlClient, itClient, deClient, scrutClient].map((c) =>
          c.post(`/api/v1/topics/${t.id}/questions/${q.body.id}/answers/${a.body.id}/claps`),
        ),
      );
      expect(clapResponses.every((r) => r.status < 500)).toBe(true);

      const qAfter = await nlClient.get<{ numOfUpvotes: number; numOfClaps: number }>(
        `/api/v1/topics/${t.id}/questions/${q.body.id}`,
      );
      expect(qAfter.body.numOfUpvotes).toBe(1);
      expect(qAfter.body.numOfClaps).toBe(5);
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F26-08: User Drafts cross-user isolation and summary length validation @m4 @security', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('qneg8');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const aClient = await clientAs('delegateNL');
    const bClient = await clientAs('delegateIT');

    const t = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `DraftIso ${runId}`,
      content: '<p>Iso</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      const draft = await aClient.post<{ id: string }>('/api/v1/drafts', {
        type: 'QUESTION',
        refId: t.id,
        summary: `PrivateDraft ${runId}`,
        text: 'Secret notes',
      });
      expect(draft.status).toBe(201);

      expect([403, 404]).toContain((await bClient.get(`/api/v1/drafts/${draft.body.id}`)).status);
      expect([403, 404]).toContain(
        (await bClient.put(`/api/v1/drafts/${draft.body.id}`, { summary: 'Steal', text: 'X' }))
          .status,
      );
      expect([403, 404]).toContain(
        (await bClient.delete(`/api/v1/drafts/${draft.body.id}`)).status,
      );

      const badDraft = await aClient.post('/api/v1/drafts', {
        type: 'QUESTION',
        refId: t.id,
        summary: 'x'.repeat(101),
        text: 'Too long',
      });
      expect(badDraft.status).toBe(400);
      assertCanonicalError(badDraft);

      await aClient.delete(`/api/v1/drafts/${draft.body.id}`);
    } finally {
      await adminClient.delete(`/api/v1/topics/${t.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
