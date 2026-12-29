import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createPngBuffer,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  PERSONAS,
  pastIso,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 4 — S10: GA Communications Hub, Deadlines, Useful Links & Engagement Analytics', () => {
  test('S10: Dashboard manager publishes news/deadlines/links, mobile delegates read, admin views Recharts stats @m5 @a11y @zero-3p @mailpit @bug-fix', async ({
    browser,
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('s10');
    const dashClient = await clientAs('dashboardMgr');

    const img = await dashClient.uploadMultipart<{ id: string }>('/api/v1/media/images', {
      file: { name: 'news.png', mimeType: 'image/png', buffer: createPngBuffer(900, 600) },
    });
    expect(img.status).toBe(201);
    const sentAt = new Date();
    const comm = await dashClient.post<{ id: string }>('/api/v1/communications', {
      name: `Plenary Update ${runId}`,
      brief: `Schedule update ${runId}`,
      content: '<p>Doors open at 09:00</p>',
      date: new Date().toISOString(),
      imageMediaId: img.body.id,
      notifyScheduledAt: new Date(Date.now() + 2_000).toISOString(),
    });
    expect(comm.status).toBe(201);
    const pastDead = await dashClient.post<{ id: string }>('/api/v1/calendar', {
      name: `PastDead ${runId}`,
      startsAt: pastIso(86_400),
      target: 'NRs',
      action: 'Check',
      actionColor: 'ESNcyan',
    });
    expect(pastDead.status).toBe(201);
    expect(
      (
        await dashClient.put(`/api/v1/calendar/${pastDead.body.id}`, {
          name: `PastDead Edited ${runId}`,
          startsAt: pastIso(86_400),
          target: 'All',
          action: 'Verified',
          actionColor: 'ESNgreen',
        })
      ).status,
    ).toBe(200);
    const futureDead = await dashClient.post<{ id: string }>('/api/v1/calendar', {
      name: `UpcomingDead ${runId}`,
      startsAt: futureIso(48 * 60),
      target: 'Delegates',
      action: 'Submit',
      actionColor: 'ESNorange',
    });
    expect(futureDead.status).toBe(201);
    const link = await dashClient.post<{ id: string }>('/api/v1/useful-links', {
      name: `Handbook ${runId}`,
      url: 'https://esn.org/handbook',
    });
    expect(link.status).toBe(201);

    const nlCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const nlPage = await nlCtx.newPage();
    const nlGuard = attachZeroThirdPartyGuard(nlPage);

    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const adminPage = await adminCtx.newPage();
    const adminGuard = attachZeroThirdPartyGuard(adminPage);

    try {
      await loginAs(nlPage, PERSONAS.delegateNL.id);
      await nlPage.goto(`${e2eEnv.baseUrl}/dashboard`);
      await expect(nlPage.getByText(`Plenary Update ${runId}`)).toBeVisible();
      await assertWcagAA(nlPage, 'S10 Dashboard Mobile');
      expect(
        await nlPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      ).toBe(true);

      await mailpit.waitForEmail({
        to: PERSONAS.delegateNL.email,
        bodyContains: `Plenary Update ${runId}`,
        receivedAfter: sentAt,
        timeoutMs: 20_000,
      });

      await loginAs(adminPage, PERSONAS.admin.id);
      await adminPage.goto(`${e2eEnv.baseUrl}/dashboard`);
      await assertWcagAA(adminPage, 'S10 Dashboard Desktop Admin');
      const adminNav = adminPage.getByRole('navigation', { name: 'Primary navigation' });
      await adminNav.getByRole('link', { name: 'Statistics' }).click();
      await expect(adminPage.locator('.recharts-wrapper').first()).toBeVisible();
      await assertWcagAA(adminPage, 'S10 Statistics Desktop Admin');

      nlGuard.assertNoThirdPartyRequests();
      adminGuard.assertNoThirdPartyRequests();
    } finally {
      nlGuard.detach();
      adminGuard.detach();
      await nlCtx.close();
      await adminCtx.close();
      if (comm.body?.id) await dashClient.delete(`/api/v1/communications/${comm.body.id}`);
      if (pastDead.body?.id) await dashClient.delete(`/api/v1/calendar/${pastDead.body.id}`);
      if (futureDead.body?.id) await dashClient.delete(`/api/v1/calendar/${futureDead.body.id}`);
      if (link.body?.id) await dashClient.delete(`/api/v1/useful-links/${link.body.id}`);
    }
  });
});
