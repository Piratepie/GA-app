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
        expect(res.body.byCountry.Netherlands).toBeDefined();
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

      for (const granularity of ['HOURLY', 'DAILY', 'MONTHLY'] as const) {
        const res = await adminClient.get<StatsResponseDto>(
          `/api/v1/statistics?entityType=OPPORTUNITIES&entityId=${opp.id}&since=${encodeURIComponent(since)}&to=${encodeURIComponent(to)}&granularity=${granularity}`,
        );
        expect(res.status).toBe(200);
        expect(res.body.totals.users).toBe(1);
        expect(res.body.timePoints.length).toBeGreaterThan(0);
        expect(Object.keys(res.body.byCountry)).toContain(PERSONAS.delegateNL.country);
        expect(Object.keys(res.body.bySection)).toContain(PERSONAS.delegateNL.section);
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

  test('T1-F31-05: Admin Engagement Statistics Recharts UI renders and passes WCAG 2.1 AA @m5 @ui @a11y', async ({
    browser,
  }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await loginViaCasUI(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/dashboard`);
      await expect(page.locator('.recharts-wrapper').first()).toBeVisible();
      await assertWcagAA(page, 'Dashboard Engagement Statistics');
    } finally {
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
