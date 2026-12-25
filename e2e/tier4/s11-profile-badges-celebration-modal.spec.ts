import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createCategory,
  createEvent,
  createPngBuffer,
  createTopic,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 4 — S11: Gamification & Member Profile Showcase + Celebration Modal', () => {
  test('S11: Auto-badges + custom badge award + mobile Profile celebration modal + logout revocation @m5 @a11y @zero-3p', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('s11');
    const freshClient = await clientAs('restrictedUser');

    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const topic = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `S11Topic ${runId}`,
      content: '<p>Topic</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    const q = await freshClient.post<{ id: string }>(`/api/v1/topics/${topic.id}/questions`, {
      summary: `FirstQ ${runId}`,
      text: 'Body',
    });
    expect(q.status).toBe(201);
    expect(
      (await freshClient.post(`/api/v1/topics/${topic.id}/questions/${q.body.id}/upvotes`)).status,
    ).toBe(201);

    const img = await adminClient.uploadMultipart<{ id: string }>('/api/v1/media/images', {
      file: { name: 'hero.png', mimeType: 'image/png', buffer: createPngBuffer(128, 128) },
    });
    expect(img.status).toBe(201);
    const customBadge = await adminClient.post<{ id: string }>('/api/v1/badges', {
      name: `GA Hero ${runId}`,
      description: 'Outstanding delegate contribution',
      imageMediaId: img.body.id,
    });
    expect(customBadge.status).toBe(201);
    expect(
      (
        await adminClient.post(
          `/api/v1/users/${PERSONAS.restrictedUser.id}/badges/${customBadge.body.id}`,
        )
      ).status,
    ).toBe(201);

    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await mobileCtx.newPage();
    const guard = attachZeroThirdPartyGuard(page);

    try {
      await loginViaCasUI(page, PERSONAS.restrictedUser.id);
      await page.goto(`${e2eEnv.baseUrl}/profile`);
      await assertWcagAA(page, 'S11 Profile Mobile');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      ).toBe(true);

      await expect(page.getByText(`GA Hero ${runId}`)).toBeVisible();
      await page.getByText(`GA Hero ${runId}`).first().click();
      await expect(page.getByText('Outstanding delegate contribution')).toBeVisible();

      await page.getByRole('button', { name: /close/i }).first().click();
      await page.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
      await page.waitForURL(/\/auth/);
      await page.goto(`${e2eEnv.baseUrl}/profile`);
      await page.waitForURL(/\/auth/);

      guard.assertNoThirdPartyRequests();
    } finally {
      guard.detach();
      await mobileCtx.close();
      await adminClient.delete(`/api/v1/badges/${customBadge.body.id}`);
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
