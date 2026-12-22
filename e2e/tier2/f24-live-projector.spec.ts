import {
  assertCanonicalError,
  createCategory,
  createEvent,
  createTopic,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 2 — F24: Live Wall Projector Mode Negative & Resilience', () => {
  test('T2-F24-01: Non-LIVE (STANDARD) topic returns 400/404 on messages API and clean 404 in Projector UI @m3 @ui', async ({
    adminClient,
    browser,
  }) => {
    const runId = uniqueRunId('pneg1');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const std = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `StdNotLive ${runId}`,
      content: '<p>Standard</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const pageErrors: Error[] = [];
    page.on('pageerror', (e) => pageErrors.push(e));
    try {
      const apiRes = await adminClient.get(`/api/v1/topics/${std.id}/messages`);
      expect([400, 404]).toContain(apiRes.status);
      assertCanonicalError(apiRes);

      await loginViaCasUI(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/topics/${std.id}/live/projector`);
      await expect(page.getByText(/not found|not a live/i)).toBeVisible();
      expect(pageErrors).toHaveLength(0);
    } finally {
      await ctx.close();
      await adminClient.delete(`/api/v1/topics/${std.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F24-02: Non-existent topic ID on Projector Mode renders clean 404 with zero JS pageerrors @m3 @ui', async ({
    anonClient,
    browser,
  }) => {
    // Prove /api/v1/topics/:id route is mounted behind auth middleware (returns 404 on M1)
    const anonTopicRes = await anonClient.get('/api/v1/topics/nonexistent-live-topic-999');
    expect(anonTopicRes.status).toBe(401);
    expect(assertCanonicalError(anonTopicRes).error.code).toBe('UNAUTHORIZED');

    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const pageErrors: Error[] = [];
    const serverErrors: Array<{ url: string; status: number }> = [];
    page.on('pageerror', (e) => pageErrors.push(e));
    page.on('response', (res) => {
      if (res.status() >= 500) {
        serverErrors.push({ url: res.url(), status: res.status() });
      }
    });
    try {
      await loginViaCasUI(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/topics/nonexistent-live-topic-999/live/projector`);
      await expect(page.getByText(/not found/i)).toBeVisible();
      expect(pageErrors).toHaveLength(0);
      expect(serverErrors).toHaveLength(0);
    } finally {
      await ctx.close();
    }
  });

  test('T2-F24-03: Unauthenticated access to Projector Mode redirects to /auth with zero topic leakage @m3 @security @ui', async ({
    adminClient,
    browser,
  }) => {
    const runId = uniqueRunId('pneg3');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const live = await createTopic(adminClient, {
      type: 'LIVE',
      name: `SecretPlenary ${runId}`,
      content: '<p>Live</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      mustBeSigned: false,
      appreciations: true,
    });

    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await page.goto(`${e2eEnv.baseUrl}/topics/${live.id}/live/projector`);
      await page.waitForURL(/\/auth/);
      expect(await page.content()).not.toContain(`SecretPlenary ${runId}`);
    } finally {
      await ctx.close();
      await adminClient.delete(`/api/v1/topics/${live.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F24-04: Draft LIVE topic is hidden from non-admins in Projector Mode and API @m3 @security @ui', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('pneg4');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const delClient = await clientAs('delegateNL');

    const draft = await createTopic(adminClient, {
      type: 'LIVE',
      name: `Internal Draft Plenary ${runId}`,
      content: '<p>Draft</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: null,
      mustBeSigned: false,
      appreciations: true,
    });

    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      expect([403, 404]).toContain((await delClient.get(`/api/v1/topics/${draft.id}`)).status);
      await loginViaCasUI(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/topics/${draft.id}/live/projector`);
      expect(await page.content()).not.toContain(`Internal Draft Plenary ${runId}`);
    } finally {
      await ctx.close();
      await adminClient.delete(`/api/v1/topics/${draft.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F24-05: Disabled appreciations hides column & SSE reconnect resyncs missed messages @m3 @ui @sse', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('pneg5');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const nlClient = await clientAs('delegateNL');

    const live = await createTopic(adminClient, {
      type: 'LIVE',
      name: `NoAppLive ${runId}`,
      content: '<p>No app</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      mustBeSigned: false,
      appreciations: false,
    });
    await adminClient.post(`/api/v1/topics/${live.id}/open`);

    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await loginViaCasUI(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/topics/${live.id}/live/projector`);
      await expect(page.getByRole('button', { name: /appreciations/i })).toHaveCount(0);

      await ctx.setOffline(true);
      await nlClient.post(`/api/v1/topics/${live.id}/messages`, {
        type: 'QUESTION',
        summary: `OfflineMissed ${runId}`,
        text: 'Posted while projector offline',
        anonymous: false,
      });
      await ctx.setOffline(false);

      await expect(page.getByText(`OfflineMissed ${runId}`)).toBeVisible({ timeout: 10_000 });
    } finally {
      await ctx.close();
      await adminClient.delete(`/api/v1/topics/${live.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
