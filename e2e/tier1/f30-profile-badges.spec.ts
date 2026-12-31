import {
  attachZeroThirdPartyGuard,
  BUILT_IN_BADGE_SPECS,
  createCategory,
  createEvent,
  createPngBuffer,
  createTopic,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  patchConfig,
  signOut,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

interface BadgeDto {
  id: string;
  name: string;
  description: string;
  isBuiltIn: boolean;
  imageUrl: string;
}

interface UserBadgeDto {
  badgeId: string;
  earnedAt: string;
  firstSeenAt: string | null;
}

test.describe
  .serial('Tier 1 — F30: Profile & Badges (Built-In + Custom + Automatic)', () => {
    test('T1-F30-01: Profile origin formatting, feedback mailto, privacy link, and logout revocation @m5 @ui', async ({
      adminClient,
      browser,
    }) => {
      await withConfigBackup(adminClient, async () => {
        expect(
          (
            await patchConfig(adminClient, {
              usersOriginDisplay: 'both',
              supportEmail: 'ga-support@esn.test',
              privacyPolicyUrl: 'https://esn.org/privacy',
              legalEntityName: 'ESN AISBL',
            })
          ).status,
        ).toBe(200);

        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        try {
          await loginAs(page, PERSONAS.delegateNL.id);
          await page.goto(`${e2eEnv.baseUrl}/profile`);
          await expect(page.getByText('Netherlands - ESN Leiden')).toBeVisible();
          await expect(page.getByRole('link', { name: /send feedback/i })).toHaveAttribute(
            'href',
            'mailto:ga-support@esn.test',
          );
          await expect(page.getByRole('link', { name: /privacy policy/i })).toHaveAttribute(
            'href',
            'https://esn.org/privacy',
          );

          await signOut(page);
          await page.waitForURL(/\/auth/);
          const me = await page.request.get(`${e2eEnv.apiUrl}/api/v1/auth/me`);
          expect(me.status()).toBe(401);
        } finally {
          await ctx.close();
        }
      });
    });

    test('T1-F30-02: Exhaustive check of ALL built-in badges and same-origin SVGs + NOT_FOUND.svg @m5 @zero-3p', async ({
      adminClient,
      anonClient,
    }) => {
      const res = await adminClient.get<{ badges: BadgeDto[] }>('/api/v1/badges');
      expect(res.status).toBe(200);

      for (const spec of BUILT_IN_BADGE_SPECS) {
        const found = res.body.badges.find((b) => b.id === spec.id);
        expect(found, `Missing built-in badge ${spec.id}`).toBeDefined();
        expect(found?.isBuiltIn).toBe(true);
        expect(found?.name).toBe(spec.name);
        expect(found?.description).toBe(spec.description);

        const svgRes = await anonClient.get<string>(`/badges/${spec.id}.svg`);
        expect(svgRes.status).toBe(200);
        expect(svgRes.rawText).toContain('<svg');
      }

      const fallbackSvg = await anonClient.get<string>('/badges/NOT_FOUND.svg');
      expect(fallbackSvg.status).toBe(200);
      expect(fallbackSvg.rawText).toContain('<svg');
    });

    test('T1-F30-03: Auto-Triggers #1, #2, #4 — RISING_STAR, FIRST_QUESTION, FIRST_DANCE @m5', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('b124');
      const cat = await createCategory(adminClient);
      const evt = await createEvent(adminClient);
      const subjClient = await clientAs('scrutineer');
      const firstClient = await clientAs('delegateNL');
      const secondClient = await clientAs('delegateIT');

      const t = await createTopic(adminClient, {
        type: 'STANDARD',
        name: `BadgeT ${runId}`,
        content: '<p>Body</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        subjects: [{ type: 'USER', userId: PERSONAS.scrutineer.id }],
      });

      try {
        await firstClient.post(`/api/v1/topics/${t.id}/posts`, {
          kind: 'QUESTION',
          summary: `First Q ${runId}`,
          text: 'Body 1',
        });
        await secondClient.post(`/api/v1/topics/${t.id}/posts`, {
          kind: 'QUESTION',
          summary: `Second Q ${runId}`,
          text: 'Body 2',
        });

        const subjBadges = await subjClient.get<{ badges: UserBadgeDto[] }>(
          '/api/v1/users/me/badges',
        );
        const firstBadges = await firstClient.get<{ badges: UserBadgeDto[] }>(
          '/api/v1/users/me/badges',
        );
        const secondBadges = await secondClient.get<{ badges: UserBadgeDto[] }>(
          '/api/v1/users/me/badges',
        );

        expect(subjBadges.body.badges.some((b) => b.badgeId === 'RISING_STAR')).toBe(true);
        expect(firstBadges.body.badges.some((b) => b.badgeId === 'FIRST_QUESTION')).toBe(true);
        expect(firstBadges.body.badges.some((b) => b.badgeId === 'FIRST_DANCE')).toBe(true);
        expect(secondBadges.body.badges.some((b) => b.badgeId === 'FIRST_QUESTION')).toBe(true);
      } finally {
        await adminClient.delete(`/api/v1/topics/${t.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T1-F30-04: Auto-Trigger #3 — QUESTIONS_MASTER awarded upon 10th standard question @m5', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('bqm');
      const cat = await createCategory(adminClient);
      const evt = await createEvent(adminClient);
      const freshClient = await clientAs('restrictedUser');

      const t = await createTopic(adminClient, {
        type: 'STANDARD',
        name: `QMaster ${runId}`,
        content: '<p>Body</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
      });

      try {
        for (let i = 1; i <= 10; i += 1) {
          const res = await freshClient.post(`/api/v1/topics/${t.id}/posts`, {
            kind: 'QUESTION',
            summary: `Q${i} ${runId}`,
            text: `Body ${i}`,
          });
          expect(res.status).toBe(201);
        }
        const badges = await freshClient.get<{ badges: UserBadgeDto[] }>('/api/v1/users/me/badges');
        expect(badges.status).toBe(200);
        expect(badges.body.badges.some((b) => b.badgeId === 'QUESTIONS_MASTER')).toBe(true);
      } finally {
        await adminClient.delete(`/api/v1/topics/${t.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T1-F30-05: Auto-Triggers #5 & #6 — NEWCOMER (>=1) and LOVE_GIVER (>=15 across questions + live messages) @m5', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('blove');
      const cat = await createCategory(adminClient);
      const evt = await createEvent(adminClient);
      const freshClient = await clientAs('restrictedUser');

      const stdT = await createTopic(adminClient, {
        type: 'STANDARD',
        name: `LoveStd ${runId}`,
        content: '<p>Std</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
      });
      const liveT = await createTopic(adminClient, {
        type: 'LIVE',
        name: `LoveLive ${runId}`,
        content: '<p>Live</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        mustBeSigned: false,
        appreciations: true,
      });
      await adminClient.post(`/api/v1/topics/${liveT.id}/open`);

      try {
        for (let i = 0; i < 8; i += 1) {
          const q = await adminClient.post<{ id: string }>(`/api/v1/topics/${stdT.id}/posts`, {
            kind: 'QUESTION',
            summary: `LQ${i} ${runId}`,
            text: 'Body',
          });
          await freshClient.post(`/api/v1/topics/${stdT.id}/posts/${q.body.id}/reactions`);
        }
        for (let i = 0; i < 7; i += 1) {
          const m = await adminClient.post<{ id: string }>(`/api/v1/topics/${liveT.id}/posts`, {
            kind: 'QUESTION',
            summary: `LM${i} ${runId}`,
            text: 'Body',
            anonymous: false,
          });
          await freshClient.post(`/api/v1/topics/${liveT.id}/posts/${m.body.id}/reactions`);
        }

        const badges = await freshClient.get<{ badges: UserBadgeDto[] }>('/api/v1/users/me/badges');
        expect(badges.body.badges.some((b) => b.badgeId === 'NEWCOMER')).toBe(true);
        expect(badges.body.badges.some((b) => b.badgeId === 'LOVE_GIVER')).toBe(true);
      } finally {
        await adminClient.delete(`/api/v1/topics/${stdT.id}`);
        await adminClient.delete(`/api/v1/topics/${liveT.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T1-F30-06: Auto-Trigger #7 — CHEERGIVER awarded upon 15 answer claps @m5', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('bclap');
      const cat = await createCategory(adminClient);
      const evt = await createEvent(adminClient);
      const freshClient = await clientAs('restrictedUser');
      const answerer = await clientAs('delegateIT');

      const t = await createTopic(adminClient, {
        type: 'STANDARD',
        name: `ClapBadge ${runId}`,
        content: '<p>Clap</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
      });

      try {
        const q = await adminClient.post<{ id: string }>(`/api/v1/topics/${t.id}/posts`, {
          kind: 'QUESTION',
          summary: `CQ ${runId}`,
          text: 'Body',
        });
        for (let i = 0; i < 15; i += 1) {
          const a = await answerer.post<{ id: string }>(`/api/v1/topics/${t.id}/posts`, {
            kind: 'ANSWER',
            parentId: q.body.id,
            text: `Ans ${i}`,
          });
          await freshClient.post(`/api/v1/topics/${t.id}/posts/${a.body.id}/reactions`);
        }

        const badges = await freshClient.get<{ badges: UserBadgeDto[] }>('/api/v1/users/me/badges');
        expect(badges.body.badges.some((b) => b.badgeId === 'CHEERGIVER')).toBe(true);
      } finally {
        await adminClient.delete(`/api/v1/topics/${t.id}`);
        await adminClient.delete(`/api/v1/categories/${cat.id}`);
        await adminClient.delete(`/api/v1/events/${evt.id}`);
      }
    });

    test('T1-F30-07: Custom Badge CRUD and Admin manual award / revoke @m5', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('bcust');
      const delClient = await clientAs('delegateNL');

      const img = await adminClient.uploadMultipart<{ id: string }>('/api/v1/media/images', {
        file: { name: 'badge.png', mimeType: 'image/png', buffer: createPngBuffer(128, 128) },
      });
      expect(img.status).toBe(201);

      const created = await adminClient.post<BadgeDto>('/api/v1/badges', {
        name: `Best Speaker ${runId}`,
        description: 'Voted best plenary speaker',
        imageMediaId: img.body.id,
      });
      expect(created.status).toBe(201);

      try {
        expect(
          (
            await adminClient.put(`/api/v1/badges/${created.body.id}`, {
              name: `Top Speaker ${runId}`,
              description: 'Updated desc',
              imageMediaId: img.body.id,
            })
          ).status,
        ).toBe(200);

        expect(
          (
            await adminClient.post(
              `/api/v1/users/${PERSONAS.delegateNL.id}/badges/${created.body.id}`,
            )
          ).status,
        ).toBe(201);
        expect(
          (await adminClient.post(`/api/v1/users/${PERSONAS.delegateNL.id}/badges/CHAIRING_WIZARD`))
            .status,
        ).toBe(201);

        const earned = await delClient.get<{ badges: UserBadgeDto[] }>('/api/v1/users/me/badges');
        expect(earned.body.badges.some((b) => b.badgeId === created.body.id)).toBe(true);
        expect(earned.body.badges.some((b) => b.badgeId === 'CHAIRING_WIZARD')).toBe(true);

        expect(
          (
            await adminClient.delete(
              `/api/v1/users/${PERSONAS.delegateNL.id}/badges/CHAIRING_WIZARD`,
            )
          ).status,
        ).toBe(204);
      } finally {
        await adminClient.delete(`/api/v1/badges/${created.body.id}`);
      }
    });

    test('T1-F30-08: Owner-only firstSeenAt celebration modal on Profile clears unseen state after view @m5 @ui', async ({
      adminClient,
      browser,
      clientAs,
    }) => {
      const delClient = await clientAs('delegateNL');

      await adminClient.delete(`/api/v1/users/${PERSONAS.delegateNL.id}/badges/JOKER`);
      expect(
        (await adminClient.post(`/api/v1/users/${PERSONAS.delegateNL.id}/badges/JOKER`)).status,
      ).toBe(201);

      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      const guard = attachZeroThirdPartyGuard(page);
      try {
        await loginAs(page, PERSONAS.delegateNL.id);
        await page.goto(`${e2eEnv.baseUrl}/profile`);
        await page.getByText('Joker').first().click();
        await expect(page.getByText(/sovereign of the spam chats/i)).toBeVisible();

        const detail = await delClient.get<UserBadgeDto>('/api/v1/users/me/badges/JOKER');
        expect(detail.status).toBe(200);
        expect(detail.body.firstSeenAt).not.toBeNull();
        guard.assertNoThirdPartyRequests();
      } finally {
        guard.detach();
        await ctx.close();
        await adminClient.delete(`/api/v1/users/${PERSONAS.delegateNL.id}/badges/JOKER`);
      }
    });
  });
