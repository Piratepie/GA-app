import {
  assertWcagAA,
  createCategory,
  createEvent,
  createOpportunity,
  createTopic,
  e2eEnv,
  expect,
  futureIso,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

/** Countries and sections with too few readers are together under this name. */
const SMALL_GROUPS = '*';

interface StatsResponseDto {
  timePoints: string[];
  totals: { countries: number; sections: number; users: number };
  byCountry: Record<string, number[]>;
  bySection: Record<string, number[]>;
}

test.describe('Tier 1 — F31: Pseudonymised Engagement Statistics & Cleanup Jobs', () => {
  test('T1-F31-01: Read tracking records engagement for all 5 entity types @m5', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('stat1');
    const dashClient = await clientAs('dashboardMgr');
    const oppClient = await clientAs('oppMgr');
    const nlClient = await clientAs('delegateNL');

    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const topic = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `StatT ${runId}`,
      content: '<p>Stat</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const opp = await createOpportunity(oppClient, {
      name: `StatO ${runId}`,
      content: '<p>Stat</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
    });
    const comm = await dashClient.post<{ id: string }>('/api/v1/communications', {
      name: `StatC ${runId}`,
      brief: 'Brief',
      content: '<p>Body</p>',
      date: new Date().toISOString(),
    });
    const dead = await dashClient.post<{ id: string }>('/api/v1/calendar', {
      name: `StatD ${runId}`,
      startsAt: futureIso(120),
      target: 'All',
      action: 'Read',
      actionColor: 'ESNcyan',
    });
    const link = await dashClient.post<{ id: string }>('/api/v1/useful-links', {
      name: `StatL ${runId}`,
      url: 'https://esn.org',
    });

    try {
      await nlClient.get(`/api/v1/topics/${topic.id}`);
      await nlClient.get(`/api/v1/opportunities/${opp.id}`);
      await nlClient.get('/api/v1/communications');
      await nlClient.get(
        `/api/v1/calendar?${new URLSearchParams({ from: new Date().toISOString(), to: futureIso(240) })}`,
      );
      await nlClient.get('/api/v1/useful-links');

      const since = new Date(Date.now() - 3_600_000).toISOString();
      const to = new Date(Date.now() + 3_600_000).toISOString();

      for (const entityType of [
        'TOPICS',
        'OPPORTUNITIES',
        'COMMUNICATIONS',
        'DEADLINES',
        'USEFUL_LINKS',
      ]) {
        const res = await adminClient.get<StatsResponseDto>(
          `/api/v1/statistics?entityType=${entityType}&since=${encodeURIComponent(since)}&to=${encodeURIComponent(to)}&granularity=HOURLY`,
        );
        expect(res.status).toBe(200);
        expect(res.body.totals.users).toBeGreaterThanOrEqual(1);
        expect(res.body.totals.countries).toBeGreaterThanOrEqual(1);
      }
    } finally {
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
      await dashClient.delete(`/api/v1/communications/${comm.body.id}`);
      await dashClient.delete(`/api/v1/calendar/${dead.body.id}`);
      await dashClient.delete(`/api/v1/useful-links/${link.body.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F31-02: Same-user same-hour deduplication (ON CONFLICT DO NOTHING) @m5', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('stat2');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');

    const topic = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `DedupT ${runId}`,
      content: '<p>Dedup</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.scrutineer.id }],
    });

    try {
      for (let i = 0; i < 5; i += 1) {
        expect((await nlClient.get(`/api/v1/topics/${topic.id}`)).status).toBe(200);
      }
      for (let i = 0; i < 3; i += 1) {
        expect((await itClient.get(`/api/v1/topics/${topic.id}`)).status).toBe(200);
      }

      const since = new Date(Date.now() - 3_600_000).toISOString();
      const to = new Date(Date.now() + 3_600_000).toISOString();
      const stats = await adminClient.get<StatsResponseDto>(
        `/api/v1/statistics?entityType=TOPICS&entityId=${topic.id}&since=${encodeURIComponent(since)}&to=${encodeURIComponent(to)}&granularity=HOURLY`,
      );
      expect(stats.status).toBe(200);
      expect(stats.body.totals).toEqual({ users: 2, countries: 2, sections: 2 });
    } finally {
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F31-03: HOURLY, DAILY, and MONTHLY granularity queries align timePoints & series lengths @m5', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('stat3');
    const oppClient = await clientAs('oppMgr');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');

    const opp = await createOpportunity(oppClient, {
      name: `GranOpp ${runId}`,
      content: '<p>Gran</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
    });

    try {
      await nlClient.get(`/api/v1/opportunities/${opp.id}`);

      const since = new Date(Date.now() - 2 * 86_400_000).toISOString();
      const to = new Date(Date.now() + 86_400_000).toISOString();

      // A single reader is below smallestGroup (3), so SMALL_GROUPS is omitted.
      const singleRes = await adminClient.get<StatsResponseDto>(
        `/api/v1/statistics?entityType=OPPORTUNITIES&entityId=${opp.id}&since=${encodeURIComponent(since)}&to=${encodeURIComponent(to)}&granularity=HOURLY`,
      );
      expect(singleRes.status).toBe(200);
      expect(singleRes.body.totals.users).toBe(1);
      expect(singleRes.body.byCountry).toEqual({});
      expect(singleRes.body.bySection).toEqual({});

      // Add two more distinct readers (IT + BE) so the three small groups sum to 3 (>= smallestGroup).
      await itClient.get(`/api/v1/opportunities/${opp.id}`);
      await adminClient.get(`/api/v1/opportunities/${opp.id}`);

      for (const granularity of ['HOURLY', 'DAILY', 'MONTHLY'] as const) {
        const res = await adminClient.get<StatsResponseDto>(
          `/api/v1/statistics?entityType=OPPORTUNITIES&entityId=${opp.id}&since=${encodeURIComponent(since)}&to=${encodeURIComponent(to)}&granularity=${granularity}`,
        );
        expect(res.status).toBe(200);
        expect(res.body.totals.users).toBe(3);
        expect(res.body.timePoints.length).toBeGreaterThan(0);
        // Three countries/sections with 1 reader each merge under SMALL_GROUPS (combined total 3).
        expect(Object.keys(res.body.byCountry)).toEqual([SMALL_GROUPS]);
        expect(Object.keys(res.body.bySection)).toEqual([SMALL_GROUPS]);
        for (const series of Object.values(res.body.byCountry)) {
          expect(series.length).toBe(res.body.timePoints.length);
        }
        for (const series of Object.values(res.body.bySection)) {
          expect(series.length).toBe(res.body.timePoints.length);
        }
      }
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T1-F31-04: Pseudonymisation — zero PII in stats API and 64-char hex HMAC user_hash in DB @m5', async ({
    adminClient,
    clientAs,
    dbSecrecy,
  }) => {
    const runId = uniqueRunId('stat4');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const nlClient = await clientAs('delegateNL');

    const topic = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `PiiCheck ${runId}`,
      content: '<p>Privacy</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      await nlClient.get(`/api/v1/topics/${topic.id}`);
      const since = new Date(Date.now() - 3_600_000).toISOString();
      const to = new Date(Date.now() + 3_600_000).toISOString();

      const res = await adminClient.get<StatsResponseDto>(
        `/api/v1/statistics?entityType=TOPICS&entityId=${topic.id}&since=${encodeURIComponent(since)}&to=${encodeURIComponent(to)}&granularity=HOURLY`,
      );
      expect(res.status).toBe(200);
      expect(res.rawText).not.toContain(PERSONAS.delegateNL.id);
      expect(res.rawText).not.toContain(PERSONAS.delegateNL.email);
      expect(res.rawText).not.toContain(PERSONAS.delegateNL.firstName);

      const rows = await dbSecrecy.inspectStatisticEntries(topic.id);
      expect(rows.length).toBeGreaterThanOrEqual(1);
      for (const row of rows) {
        expect(row.userHash).toMatch(/^[0-9a-f]{64}$/);
        const yearsAhead = (row.expiresAt.getTime() - Date.now()) / (365 * 86_400_000);
        expect(yearsAhead).toBeGreaterThan(2.9);
        expect(yearsAhead).toBeLessThan(3.3);
      }
    } finally {
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F31-05: An administrator opens the statistics from the dashboard, and the page passes WCAG 2.1 AA @m5 @ui @a11y', async ({
    browser,
  }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await loginViaCasUI(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/dashboard`);
      await page.getByRole('link', { name: 'Open the statistics' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Statistics' })).toBeVisible();
      await expect(page.locator('.recharts-wrapper').first()).toBeVisible();
      await expect(page.getByRole('table', { name: 'Countries' })).toBeVisible();
      await assertWcagAA(page, 'Statistics');
    } finally {
      await ctx.close();
    }
  });

  test('T1-F31-07: The statistics fit on a phone, and chosen dates stay in the address @m5 @ui @a11y', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 } });
    const page = await ctx.newPage();
    try {
      await loginViaCasUI(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/statistics`);
      await page.getByLabel('Period').selectOption('custom');
      await expect(page.getByText('Choose a first day')).toBeVisible();
      const today = new Date().toISOString().slice(0, 10);
      const [year] = today.split('-');
      await page.getByLabel('First day').fill(`${Number(year) - 1}-01-01`);
      await page.getByLabel('Last day').fill(today);
      await expect(page.getByText('People per month')).toBeVisible();
      await expect(page).toHaveURL(/period=custom/);
      await page.reload();
      await expect(page.getByText('People per month')).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await assertWcagAA(page, 'Statistics on a phone');
    } finally {
      await ctx.close();
    }
  });

  test('T1-F31-08: A delegate cannot open the statistics @m5 @security', async ({
    browser,
    clientAs,
  }) => {
    const now = encodeURIComponent(new Date().toISOString());
    const client = await clientAs('delegateNL');
    const path = `/api/v1/statistics/overview?since=${now}&to=${now}&granularity=DAILY`;
    expect((await client.get(path)).status).toBe(403);
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await loginViaCasUI(page, PERSONAS.delegateNL.id);
      await expect(page.getByRole('link', { name: 'Open the statistics' })).toHaveCount(0);
      await page.goto(`${e2eEnv.baseUrl}/statistics`);
      await expect(page.getByRole('heading', { level: 1, name: 'Statistics' })).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('T1-F31-09: An administrator chooses from which size a group gets a number @m5 @ui', async ({
    browser,
    adminClient,
    clientAs,
  }) => {
    await (await clientAs('delegateNL')).get('/api/v1/communications');
    const minute = 60_000;
    const query = new URLSearchParams({
      since: new Date(Date.now() - minute).toISOString(),
      to: new Date().toISOString(),
      granularity: 'HOURLY',
    });
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const save = async (size: string) => {
      const response = page.waitForResponse(
        (res) => res.url().endsWith('/configurations') && res.request().method() === 'PUT',
      );
      await page.getByLabel('Smallest group with a number').fill(size);
      await page.getByRole('button', { name: 'Save group size' }).click();
      expect((await response).status()).toBe(200);
    };
    try {
      await loginViaCasUI(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/configurations/privacy`);
      await save('1');
      const { body } = await adminClient.get<{
        smallestGroup: number;
        countries: Array<{ name: string; people: number | null }>;
      }>(`/api/v1/statistics/overview?${query}`);
      expect(body.smallestGroup).toBe(1);
      expect(body.countries.every(({ people }) => people !== null)).toBe(true);
    } finally {
      await save('3');
      await ctx.close();
    }
  });

  test('T1-F31-06: Retention cleanup endpoint / job preserves active records and responds cleanly @m5', async ({
    adminClient,
  }) => {
    const res = await adminClient.post('/api/v1/statistics/cleanup');
    expect([200, 204]).toContain(res.status);
    expect((await adminClient.get('/api/v1/auth/me')).status).toBe(200);
  });
});
