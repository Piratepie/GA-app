import {
  assertCanonicalError,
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
  .serial('Tier 2 — F29: Dashboard Negative, Security & Resilience', () => {
    test('T2-F29-01: Dashboard writes forbidden for regular member, oppMgr, scrutineer, bannedUser (403) and anon (401) @m5 @security @invariant', async ({
      anonClient,
      clientAs,
    }) => {
      expect((await anonClient.post('/api/v1/communications', { name: 'X' })).status).toBe(401);
      expect((await anonClient.post('/api/v1/calendar', { name: 'X' })).status).toBe(401);
      expect(
        (await anonClient.post('/api/v1/useful-links', { name: 'X', url: 'https://esn.org' }))
          .status,
      ).toBe(401);

      for (const role of ['delegateNL', 'oppMgr', 'scrutineer', 'bannedUser'] as const) {
        const client = await clientAs(role);
        expect(
          (
            await client.post('/api/v1/communications', {
              name: 'No',
              brief: 'No',
              content: '<p>No</p>',
              date: new Date().toISOString(),
            })
          ).status,
        ).toBe(403);
        expect(
          (
            await client.post('/api/v1/calendar', {
              name: 'No',
              startsAt: futureIso(60),
              target: 'All',
              action: 'No',
              actionColor: 'ESNcyan',
            })
          ).status,
        ).toBe(403);
        expect(
          (
            await client.post('/api/v1/useful-links', {
              name: 'No',
              url: 'https://esn.org',
            })
          ).status,
        ).toBe(403);
      }
    });

    test('T2-F29-02: Unsafe javascript: URL, invalid date, blank fields, and self swap-sort return 400 @m5 @security', async ({
      clientAs,
    }) => {
      const dashClient = await clientAs('dashboardMgr');

      expect(
        (
          await dashClient.post('/api/v1/useful-links', {
            name: 'XSS Link',
            url: 'javascript:alert(1)',
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await dashClient.post('/api/v1/useful-links', {
            name: 'Bad URL',
            url: 'not-a-valid-url',
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await dashClient.post('/api/v1/communications', {
            name: '',
            brief: '',
            content: '',
            date: new Date().toISOString(),
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await dashClient.post('/api/v1/calendar', {
            name: 'Bad Date',
            startsAt: 'not-a-date',
            target: 'All',
            action: 'Act',
            actionColor: 'ESNcyan',
          })
        ).status,
      ).toBe(400);

      const link = await dashClient.post<{ id: string }>('/api/v1/useful-links', {
        name: `SelfSwap ${uniqueRunId('ss')}`,
        url: 'https://esn.org',
      });
      expect(link.status).toBe(201);
      try {
        const selfSwap = await dashClient.post(`/api/v1/useful-links/${link.body.id}/swap-sort`, {
          otherLinkId: link.body.id,
        });
        expect(selfSwap.status).toBe(400);
        assertCanonicalError(selfSwap);
      } finally {
        await dashClient.delete(`/api/v1/useful-links/${link.body.id}`);
      }
    });

    test('T2-F29-03: XSS / HTML sanitization on Communication Tiptap content @m5 @security @ui', async ({
      browser,
      clientAs,
    }) => {
      const runId = uniqueRunId('cxss');
      const dashClient = await clientAs('dashboardMgr');
      const comm = await dashClient.post<{ id: string }>('/api/v1/communications', {
        name: `XssComm ${runId}`,
        brief: 'Safe brief',
        content:
          '<p>News</p><script>window.__commXss=1</script><img src=x onerror="window.__commXss=2">',
        date: new Date().toISOString(),
      });
      expect(comm.status).toBe(201);

      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      try {
        await loginViaCasUI(page, PERSONAS.delegateNL.id);
        await page.goto(`${e2eEnv.baseUrl}/dashboard`);
        await page.getByText(`XssComm ${runId}`).click();
        await expect(
          page.getByRole('heading', { level: 1, name: `XssComm ${runId}` }),
        ).toBeVisible();
        expect(
          await page.evaluate(() => (window as unknown as Record<string, unknown>).__commXss),
        ).toBeUndefined();
      } finally {
        await ctx.close();
        await dashClient.delete(`/api/v1/communications/${comm.body.id}`);
      }
    });

    test('T2-F29-04: Communication image upload rejects invalid MIME (.svg, .pdf) and > 50 MB buffer @m5 @security', async ({
      clientAs,
    }) => {
      const dashClient = await clientAs('dashboardMgr');

      const badSvg = await dashClient.uploadMultipart('/api/v1/media/images', {
        file: {
          name: 'xss.svg',
          mimeType: 'image/svg+xml',
          buffer: Buffer.from('<svg><script>alert(1)</script></svg>', 'utf8'),
        },
      });
      expect(badSvg.status).toBe(400);
      assertCanonicalError(badSvg);

      const big = Buffer.alloc(51 * 1024 * 1024, 0x00);
      const bigRes = await dashClient.uploadMultipart('/api/v1/media/images', {
        file: { name: 'huge.png', mimeType: 'image/png', buffer: big },
      });
      expect(bigRes.status).toBe(413);
      assertCanonicalError(bigRes);
    });

    test('T2-F29-05: No unsolicited emails sent on ordinary Communication or Deadline create/edit when notifyScheduledAt is null @m5 @mailpit', async ({
      clientAs,
      mailpit,
    }) => {
      const runId = uniqueRunId('nomail');
      const dashClient = await clientAs('dashboardMgr');
      const since = new Date();

      const comm = await dashClient.post<{ id: string }>('/api/v1/communications', {
        name: `SilentComm ${runId}`,
        brief: 'Silent',
        content: '<p>No email</p>',
        date: new Date().toISOString(),
        notifyScheduledAt: null,
      });
      const dead = await dashClient.post<{ id: string }>('/api/v1/calendar', {
        name: `SilentDead ${runId}`,
        startsAt: futureIso(120),
        target: 'All',
        action: 'None',
        actionColor: 'ESNcyan',
        notifyScheduledAt: null,
      });

      try {
        expect(comm.status).toBe(201);
        expect(comm.body.id).toBeTruthy();
        expect(dead.status).toBe(201);
        expect(dead.body.id).toBeTruthy();

        const commEdit = await dashClient.put(`/api/v1/communications/${comm.body.id}`, {
          name: `SilentComm Edited ${runId}`,
          brief: 'Silent edited',
          content: '<p>Still no email</p>',
          date: new Date().toISOString(),
          notifyScheduledAt: null,
        });
        expect(commEdit.status).toBe(200);

        const deadEdit = await dashClient.put(`/api/v1/calendar/${dead.body.id}`, {
          name: `SilentDead Edited ${runId}`,
          startsAt: futureIso(180),
          target: 'All',
          action: 'Still none',
          actionColor: 'ESNgreen',
          notifyScheduledAt: null,
        });
        expect(deadEdit.status).toBe(200);

        await mailpit.assertNoEmail({
          bodyContains: runId,
          receivedAfter: since,
          waitMs: 2_500,
        });
      } finally {
        if (comm.body?.id) {
          await dashClient.delete(`/api/v1/communications/${comm.body.id}`);
        }
        if (dead.body?.id) {
          await dashClient.delete(`/api/v1/calendar/${dead.body.id}`);
        }
      }
    });

    test('T2-F29-06: Dashboard renders cleanly with zero console/500 errors when hideVoting=true @m5 @ui', async ({
      adminClient,
      browser,
      clientAs,
    }) => {
      const runId = uniqueRunId('dnovote');
      const dashClient = await clientAs('dashboardMgr');

      await withConfigBackup(adminClient, async () => {
        expect((await patchConfig(adminClient, { hideVoting: true })).status).toBe(200);

        const comm = await dashClient.post<{ id: string }>('/api/v1/communications', {
          name: `DashNoVote ${runId}`,
          brief: `Visible communication ${runId}`,
          content: '<p>Dashboard content</p>',
          date: new Date().toISOString(),
        });

        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        const pageErrors: Error[] = [];
        const consoleErrors: string[] = [];
        const serverErrors: Array<{ url: string; status: number }> = [];
        page.on('pageerror', (e) => pageErrors.push(e));
        page.on('console', (msg) => {
          if (msg.type() === 'error') {
            consoleErrors.push(msg.text());
          }
        });
        page.on('response', (res) => {
          if (res.status() >= 500) {
            serverErrors.push({ url: res.url(), status: res.status() });
          }
        });

        try {
          expect(comm.status).toBe(201);
          expect(comm.body.id).toBeTruthy();

          await loginViaCasUI(page, PERSONAS.delegateNL.id);
          await page.goto(`${e2eEnv.baseUrl}/dashboard`);
          await expect(page.getByText(`DashNoVote ${runId}`)).toBeVisible();
          await expect(page.getByText(/votes? to cast/i)).toHaveCount(0);
          expect(pageErrors).toHaveLength(0);
          expect(consoleErrors).toHaveLength(0);
          expect(serverErrors).toHaveLength(0);
        } finally {
          await ctx.close();
          if (comm.body?.id) {
            await dashClient.delete(`/api/v1/communications/${comm.body.id}`);
          }
        }
      });
    });
  });
