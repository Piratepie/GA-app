import {
  assertCanonicalError,
  createCategory,
  createEvent,
  createTopic,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  patchConfig,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

interface UserBadgeDto {
  badgeId: string;
  earnedAt: string;
  firstSeenAt: string | null;
}

test.describe
  .serial('Tier 2 — F30: Profile & Badges Security, Immutability & Edge Cases', () => {
    test('T2-F30-01: Edge Case #14 — Admin inspecting another user unseen badge NEVER sets firstSeenAt @m5', async ({
      adminClient,
      clientAs,
    }) => {
      const itClient = await clientAs('delegateIT');
      await adminClient.delete(`/api/v1/users/${PERSONAS.delegateIT.id}/badges/ONLOOKER`);
      expect(
        (await adminClient.post(`/api/v1/users/${PERSONAS.delegateIT.id}/badges/ONLOOKER`)).status,
      ).toBe(201);

      try {
        const adminView = await adminClient.get<UserBadgeDto>(
          `/api/v1/users/${PERSONAS.delegateIT.id}/badges/ONLOOKER`,
        );
        expect(adminView.status).toBe(200);
        expect(adminView.body.firstSeenAt).toBeNull();

        const ownerList = await itClient.get<{ badges: UserBadgeDto[] }>('/api/v1/users/me/badges');
        const item = ownerList.body.badges.find((b) => b.badgeId === 'ONLOOKER');
        expect(item?.firstSeenAt).toBeNull();

        const ownerView = await itClient.get<UserBadgeDto>('/api/v1/users/me/badges/ONLOOKER');
        expect(ownerView.status).toBe(200);
        expect(ownerView.body.firstSeenAt).not.toBeNull();
      } finally {
        await adminClient.delete(`/api/v1/users/${PERSONAS.delegateIT.id}/badges/ONLOOKER`);
      }
    });

    test('T2-F30-02: Built-in badge immutability and ID collision guard @m5 @security', async ({
      adminClient,
    }) => {
      expect([400, 403]).toContain((await adminClient.delete('/api/v1/badges/RISING_STAR')).status);
      expect([400, 403]).toContain(
        (
          await adminClient.put('/api/v1/badges/RISING_STAR', {
            name: 'Hacked',
            description: 'Hacked',
          })
        ).status,
      );
      expect([400, 409]).toContain(
        (
          await adminClient.post('/api/v1/badges', {
            id: 'NEWCOMER',
            name: 'Collision',
            description: 'Duplicate built-in ID',
          })
        ).status,
      );
    });

    test('T2-F30-03: Badge administration authorization boundaries (403 for non-admins, 401 for anon) @m5 @security @invariant', async ({
      anonClient,
      clientAs,
    }) => {
      expect((await anonClient.get('/api/v1/badges')).status).toBe(401);
      expect((await anonClient.get('/api/v1/users/me/badges')).status).toBe(401);

      for (const role of ['delegateNL', 'dashboardMgr', 'oppMgr', 'scrutineer'] as const) {
        const client = await clientAs(role);
        expect(
          (await client.post('/api/v1/badges', { name: 'No', description: 'No' })).status,
        ).toBe(403);
        expect(
          (await client.post(`/api/v1/users/${PERSONAS.delegateIT.id}/badges/JOKER`)).status,
        ).toBe(403);
        expect(
          (await client.delete(`/api/v1/users/${PERSONAS.delegateIT.id}/badges/JOKER`)).status,
        ).toBe(403);
        expect((await client.get(`/api/v1/users/${PERSONAS.delegateIT.id}/badges`)).status).toBe(
          403,
        );
      }
    });

    test('T2-F30-04: Idempotent auto-triggers and re-awarding preserve original earnedAt and firstSeenAt @m5', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('bidem');
      const cat = await createCategory(adminClient);
      const evt = await createEvent(adminClient);
      const nlClient = await clientAs('delegateNL');

      const t = await createTopic(adminClient, {
        type: 'STANDARD',
        name: `IdemB ${runId}`,
        content: '<p>Body</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
      });

      try {
        await nlClient.post(`/api/v1/topics/${t.id}/posts`, {
          kind: 'QUESTION',
          summary: `Q1 ${runId}`,
          text: 'Body',
        });
        const firstView = await nlClient.get<UserBadgeDto>(
          '/api/v1/users/me/badges/FIRST_QUESTION',
        );
        expect(firstView.status).toBe(200);
        const origEarned = firstView.body.earnedAt;
        const origSeen = firstView.body.firstSeenAt;

        await nlClient.post(`/api/v1/topics/${t.id}/posts`, {
          kind: 'QUESTION',
          summary: `Q2 ${runId}`,
          text: 'Body 2',
        });
        await adminClient.post(`/api/v1/users/${PERSONAS.delegateNL.id}/badges/FIRST_QUESTION`);

        const after = await nlClient.get<UserBadgeDto>('/api/v1/users/me/badges/FIRST_QUESTION');
        expect(after.body.earnedAt).toBe(origEarned);
        expect(after.body.firstSeenAt).toBe(origSeen);
      } finally {
        await adminClient.delete(`/api/v1/topics/${t.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T2-F30-05: ModuleRegistry toggle hideBadges=true returns 404 MODULE_DISABLED on badges API @m5 @security', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async () => {
        expect((await patchConfig(adminClient, { hideBadges: true })).status).toBe(200);
        const delClient = await clientAs('delegateNL');

        for (const path of ['/api/v1/badges', '/api/v1/users/me/badges']) {
          const res = await delClient.get(path);
          expect(res.status).toBe(404);
          expect(assertCanonicalError(res).error.code).toBe('MODULE_DISABLED');
        }
      });
    });

    test('T2-F30-06: Custom badge validation rejects blank fields and UI falls back to NOT_FOUND.svg @m5 @ui', async ({
      adminClient,
      browser,
    }) => {
      const bad = await adminClient.post('/api/v1/badges', { name: '', description: '' });
      expect(bad.status).toBe(400);
      assertCanonicalError(bad);

      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      try {
        await loginAs(page, PERSONAS.delegateNL.id);
        await page.goto(`${e2eEnv.baseUrl}/profile`);
        await expect(page.getByRole('heading', { name: /badges/i })).toBeVisible();
        const brokenImages = await page.evaluate(
          () =>
            Array.from(document.querySelectorAll('img')).filter(
              (img) => !img.complete || img.naturalWidth === 0,
            ).length,
        );
        expect(brokenImages).toBe(0);

        const fallback = await page.request.get(`${e2eEnv.baseUrl}/badges/NOT_FOUND.svg`);
        expect(fallback.status()).toBe(200);
        expect(fallback.headers()['content-type'] ?? '').toContain('image/svg+xml');
        expect(await fallback.text()).toContain('<svg');
      } finally {
        await ctx.close();
      }
    });
  });
