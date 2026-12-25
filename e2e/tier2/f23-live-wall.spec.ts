import {
  assertCanonicalError,
  createCategory,
  createEvent,
  createTopic,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  pastIso,
  SseClient,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 2 — F23: Live Wall Security, Bug #4, Invariants #7 & #8', () => {
  test('T2-F23-01: Invariant #7 & Bug #4 — closed, past-willCloseAt, and archived LIVE topics reject signed & anonymous posts @m3 @security @invariant @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('lneg1');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const delClient = await clientAs('delegateNL');

    const tClosed = await createTopic(adminClient, {
      type: 'LIVE',
      name: `Closed ${runId}`,
      content: '<p>Closed</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      mustBeSigned: false,
      appreciations: true,
    });
    const tExpired = await createTopic(adminClient, {
      type: 'LIVE',
      name: `Expired ${runId}`,
      content: '<p>Exp</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      willCloseAt: pastIso(5),
      mustBeSigned: false,
      appreciations: true,
    });
    await adminClient.post(`/api/v1/topics/${tExpired.id}/open`);
    await adminClient.put(`/api/v1/topics/${tExpired.id}`, {
      name: tExpired.name,
      content: tExpired.content,
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      willCloseAt: pastIso(5),
      mustBeSigned: false,
      appreciations: true,
    });

    const tArchived = await createTopic(adminClient, {
      type: 'LIVE',
      name: `Archived ${runId}`,
      content: '<p>Arch</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      mustBeSigned: false,
      appreciations: true,
    });
    await adminClient.post(`/api/v1/topics/${tArchived.id}/open`);
    const existingMsg = await delClient.post<{ id: string }>(
      `/api/v1/topics/${tArchived.id}/messages`,
      { type: 'QUESTION', summary: 'Before archive', text: 'Body', anonymous: false },
    );
    await adminClient.post(`/api/v1/topics/${tArchived.id}/archive`);

    try {
      for (const topicId of [tClosed.id, tExpired.id, tArchived.id]) {
        for (const anonymous of [false, true]) {
          const res = await delClient.post(`/api/v1/topics/${topicId}/messages`, {
            type: 'QUESTION',
            summary: 'Blocked',
            text: 'Should fail',
            anonymous,
          });
          expect(res.status).toBe(403);
          assertCanonicalError(res);
        }
      }

      const delOnArch = await delClient.delete(
        `/api/v1/topics/${tArchived.id}/messages/${existingMsg.body.id}`,
      );
      expect(delOnArch.status).toBe(403);
      assertCanonicalError(delOnArch);
    } finally {
      await adminClient.delete(`/api/v1/topics/${tClosed.id}`);
      await adminClient.delete(`/api/v1/topics/${tExpired.id}`);
      await adminClient.delete(`/api/v1/topics/${tArchived.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F23-02: Invariant #8 & Bug #4 — banned user blocked from signed/anon messages & upvotes, retains read @m3 @security @invariant @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('lneg2');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const bannedClient = await clientAs('bannedUser');

    const topic = await createTopic(adminClient, {
      type: 'LIVE',
      name: `BanLive ${runId}`,
      content: '<p>Live</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      mustBeSigned: false,
      appreciations: true,
    });
    await adminClient.post(`/api/v1/topics/${topic.id}/open`);
    const m1 = await adminClient.post<{ id: string }>(`/api/v1/topics/${topic.id}/messages`, {
      type: 'QUESTION',
      summary: 'Seed msg',
      text: 'Body',
      anonymous: false,
    });

    try {
      expect((await bannedClient.get(`/api/v1/topics/${topic.id}/messages`)).status).toBe(200);

      for (const payload of [
        { type: 'QUESTION', summary: 'S', text: 'B', anonymous: false },
        { type: 'QUESTION', summary: 'A', text: 'B', anonymous: true },
        { type: 'APPRECIATION', text: 'K', anonymous: true },
      ]) {
        const res = await bannedClient.post(`/api/v1/topics/${topic.id}/messages`, payload);
        expect(res.status).toBe(403);
        expect(assertCanonicalError(res).error.code).toBe('USER_BANNED');
      }

      const upv = await bannedClient.post(
        `/api/v1/topics/${topic.id}/messages/${m1.body.id}/upvotes`,
      );
      expect(upv.status).toBe(403);
      expect(assertCanonicalError(upv).error.code).toBe('USER_BANNED');
    } finally {
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F23-03: Invariant #8 — ESN rolesAbleToInteract enforced on signed and anonymous live messages @m3 @security @invariant', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('lneg3');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const localClient = await clientAs('delegateNL');
    const natClient = await clientAs('dashboardMgr');

    const topic = await createTopic(adminClient, {
      type: 'LIVE',
      name: `RoleLive ${runId}`,
      content: '<p>Restricted</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      mustBeSigned: false,
      appreciations: true,
      rolesAbleToInteract: ['NATIONAL_BOARD'],
    });
    await adminClient.post(`/api/v1/topics/${topic.id}/open`);

    try {
      for (const anonymous of [false, true]) {
        const blocked = await localClient.post(`/api/v1/topics/${topic.id}/messages`, {
          type: 'QUESTION',
          summary: 'Local denied',
          text: 'Body',
          anonymous,
        });
        expect(blocked.status).toBe(403);
        assertCanonicalError(blocked);
      }

      const allowed = await natClient.post(`/api/v1/topics/${topic.id}/messages`, {
        type: 'QUESTION',
        summary: `Nat allowed ${runId}`,
        text: 'Body',
        anonymous: true,
      });
      expect(allowed.status).toBe(201);
    } finally {
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F23-04: mustBeSigned and appreciations=false policies strictly enforced @m3', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('lneg4');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const delClient = await clientAs('delegateNL');

    const t1 = await createTopic(adminClient, {
      type: 'LIVE',
      name: `SignedNoApp ${runId}`,
      content: '<p>T1</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      mustBeSigned: true,
      appreciations: false,
    });
    const t2 = await createTopic(adminClient, {
      type: 'LIVE',
      name: `SignedWithApp ${runId}`,
      content: '<p>T2</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      mustBeSigned: true,
      appreciations: true,
    });
    await adminClient.post(`/api/v1/topics/${t1.id}/open`);
    await adminClient.post(`/api/v1/topics/${t2.id}/open`);

    try {
      expect(
        (
          await delClient.post(`/api/v1/topics/${t1.id}/messages`, {
            type: 'QUESTION',
            summary: 'Anon Q',
            text: 'Body',
            anonymous: true,
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await delClient.post(`/api/v1/topics/${t1.id}/messages`, {
            type: 'APPRECIATION',
            text: 'No apps',
            anonymous: false,
          })
        ).status,
      ).toBe(400);

      expect(
        (
          await delClient.post(`/api/v1/topics/${t2.id}/messages`, {
            type: 'QUESTION',
            summary: 'Anon Q blocked',
            text: 'Body',
            anonymous: true,
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await delClient.post(`/api/v1/topics/${t2.id}/messages`, {
            type: 'APPRECIATION',
            text: 'Anon app allowed',
            anonymous: true,
          })
        ).status,
      ).toBe(201);
    } finally {
      await adminClient.delete(`/api/v1/topics/${t1.id}`);
      await adminClient.delete(`/api/v1/topics/${t2.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F23-05: Input length boundaries (summary <= 100) and XSS neutralization on live messages @m3 @security @ui', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('lneg5');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const delClient = await clientAs('delegateNL');

    const topic = await createTopic(adminClient, {
      type: 'LIVE',
      name: `XssLive ${runId}`,
      content: '<p>Live</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      mustBeSigned: false,
      appreciations: true,
    });
    await adminClient.post(`/api/v1/topics/${topic.id}/open`);

    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      expect(
        (
          await delClient.post(`/api/v1/topics/${topic.id}/messages`, {
            type: 'QUESTION',
            summary: '',
            text: 'Body',
            anonymous: false,
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await delClient.post(`/api/v1/topics/${topic.id}/messages`, {
            type: 'QUESTION',
            summary: 'a'.repeat(101),
            text: 'Body',
            anonymous: false,
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await delClient.post(`/api/v1/topics/${topic.id}/messages`, {
            type: 'QUESTION',
            summary: 'a'.repeat(100),
            text: 'Body',
            anonymous: false,
          })
        ).status,
      ).toBe(201);
      expect(
        (
          await delClient.post(`/api/v1/topics/${topic.id}/messages`, {
            type: 'APPRECIATION',
            text: '   ',
            anonymous: false,
          })
        ).status,
      ).toBe(400);

      expect(
        (
          await delClient.post(`/api/v1/topics/${topic.id}/messages`, {
            type: 'QUESTION',
            summary: '<script>window.__liveXss=1</script>',
            text: '<img src=x onerror="window.__liveXss=2">',
            anonymous: false,
          })
        ).status,
      ).toBe(201);

      await loginViaCasUI(page, PERSONAS.delegateIT.id);
      await page.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/live`);
      await expect(page.getByText('a'.repeat(100))).toBeVisible();
      const xssFlag = await page.evaluate(
        () => (window as unknown as Record<string, unknown>).__liveXss,
      );
      expect(xssFlag).toBeUndefined();
    } finally {
      await ctx.close();
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F23-06: Authorization matrix on live moderation and SSE endpoints @m3 @security @invariant', async ({
    adminClient,
    anonClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('lneg6');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const aClient = await clientAs('delegateNL');
    const bClient = await clientAs('delegateIT');
    const dashClient = await clientAs('dashboardMgr');

    const topic = await createTopic(adminClient, {
      type: 'LIVE',
      name: `ModACL ${runId}`,
      content: '<p>Live</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      mustBeSigned: false,
      appreciations: true,
    });
    await adminClient.post(`/api/v1/topics/${topic.id}/open`);
    const msg = await aClient.post<{ id: string }>(`/api/v1/topics/${topic.id}/messages`, {
      type: 'QUESTION',
      summary: 'Auth test',
      text: 'Body',
      anonymous: false,
    });

    try {
      expect((await anonClient.get(`/api/v1/sse/topics/${topic.id}`)).status).toBe(401);
      expect((await anonClient.get(`/api/v1/topics/${topic.id}/messages`)).status).toBe(401);

      expect(
        (await bClient.post(`/api/v1/topics/${topic.id}/messages/${msg.body.id}/mark-complete`))
          .status,
      ).toBe(403);
      expect(
        (await bClient.delete(`/api/v1/topics/${topic.id}/messages/${msg.body.id}`)).status,
      ).toBe(403);
      expect(
        (await aClient.post(`/api/v1/topics/${topic.id}/messages/${msg.body.id}/undo-complete`))
          .status,
      ).toBe(403);
      expect(
        (await dashClient.post(`/api/v1/topics/${topic.id}/messages/${msg.body.id}/delete-and-ban`))
          .status,
      ).toBe(403);
    } finally {
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F23-07: Bug #4 — Rate limiting triggers 429 on burst anonymous live-wall spam @m3 @security @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('lneg7');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const spamClient = await clientAs('restrictedUser');

    const topic = await createTopic(adminClient, {
      type: 'LIVE',
      name: `RateLim ${runId}`,
      content: '<p>Live</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      mustBeSigned: false,
      appreciations: true,
    });
    await adminClient.post(`/api/v1/topics/${topic.id}/open`);

    try {
      let saw429 = false;
      for (let i = 0; i < 30; i += 1) {
        const res = await spamClient.post(`/api/v1/topics/${topic.id}/messages`, {
          type: 'QUESTION',
          summary: `Burst ${i} ${runId}`,
          text: 'Spam',
          anonymous: true,
        });
        if (res.status === 429) {
          assertCanonicalError(res);
          saw429 = true;
          break;
        }
        expect(res.status).toBe(201);
      }
      expect(saw429).toBe(true);
    } finally {
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F23-08: Invariant #8 — Deep zero-leakage check strips authorUserId and PII across REST and SSE @m3 @security @invariant @sse', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('lneg8');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const authorClient = await clientAs('delegateIT');
    const readerClient = await clientAs('delegateNL');

    const topic = await createTopic(adminClient, {
      type: 'LIVE',
      name: `ZeroLeak ${runId}`,
      content: '<p>Live</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      mustBeSigned: false,
      appreciations: true,
    });
    await adminClient.post(`/api/v1/topics/${topic.id}/open`);

    const sse = await SseClient.open(
      `/api/v1/sse/topics/${topic.id}`,
      await readerClient.extractCookieHeader(),
    );
    try {
      await sse.waitForEvent((f) => f.event === 'connected', 5_000);
      const { frame } = await sse.measureLatency(
        async () => {
          const r = await authorClient.post(`/api/v1/topics/${topic.id}/messages`, {
            type: 'QUESTION',
            summary: `AnonLeakProbe ${runId}`,
            text: 'Body',
            anonymous: true,
          });
          expect(r.status).toBe(201);
        },
        (f) => f.rawData.includes(`AnonLeakProbe ${runId}`),
        1_000,
      );

      const listRes = await readerClient.get(`/api/v1/topics/${topic.id}/messages`);
      expect(listRes.status).toBe(200);

      for (const payload of [frame.rawData, listRes.rawText]) {
        expect(payload).not.toContain('authorUserId');
        expect(payload).not.toContain(PERSONAS.delegateIT.id);
        expect(payload).not.toContain(PERSONAS.delegateIT.email);
        expect(payload).not.toContain(PERSONAS.delegateIT.firstName);
        expect(payload).not.toContain(PERSONAS.delegateIT.section);
      }
    } finally {
      sse.close();
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
