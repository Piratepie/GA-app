import {
  assertCanonicalError,
  createCategory,
  createEvent,
  createTopic,
  expect,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

interface StatsBody {
  timePoints: string[];
  totals: { countries: number; sections: number; users: number };
  byCountry: Record<string, number[]>;
  bySection: Record<string, number[]>;
}

test.describe('Tier 2 — F31: Engagement Statistics Security & Validation', () => {
  test('T2-F31-01: Admin-only authorization on GET /api/v1/statistics @m5 @security @invariant', async ({
    anonClient,
    clientAs,
  }) => {
    const query = `/api/v1/statistics?entityType=TOPICS&since=${encodeURIComponent(new Date(Date.now() - 86_400_000).toISOString())}&to=${encodeURIComponent(new Date().toISOString())}&granularity=DAILY`;

    expect((await anonClient.get(query)).status).toBe(401);

    for (const role of [
      'delegateNL',
      'bannedUser',
      'dashboardMgr',
      'oppMgr',
      'scrutineer',
    ] as const) {
      const client = await clientAs(role);
      const res = await client.get(query);
      expect(res.status).toBe(403);
      assertCanonicalError(res);
    }
  });

  test('T2-F31-02: Query parameter validation boundaries return 400 @m5', async ({
    adminClient,
  }) => {
    const now = new Date().toISOString();
    const earlier = new Date(Date.now() - 86_400_000).toISOString();

    const invalidQueries = [
      `/api/v1/statistics?since=${earlier}&to=${now}&granularity=DAILY`,
      `/api/v1/statistics?entityType=VOTING_SESSIONS&since=${earlier}&to=${now}&granularity=DAILY`,
      `/api/v1/statistics?entityType=TOPICS&since=${earlier}&to=${now}&granularity=YEARLY`,
      `/api/v1/statistics?entityType=TOPICS&since=not-a-date&to=${now}&granularity=DAILY`,
      `/api/v1/statistics?entityType=TOPICS&since=${now}&to=${earlier}&granularity=DAILY`,
    ];

    for (const q of invalidQueries) {
      const res = await adminClient.get(q);
      expect(res.status).toBe(400);
      assertCanonicalError(res);
    }
  });

  test('T2-F31-03: Empty future interval returns clean zeroes with zero NaN @m5', async ({
    adminClient,
  }) => {
    const res = await adminClient.get<StatsBody>(
      '/api/v1/statistics?entityType=TOPICS&entityId=no-reads-entity&since=2030-01-01T00:00:00Z&to=2030-01-03T00:00:00Z&granularity=DAILY',
    );
    expect(res.status).toBe(200);
    expect(res.body.totals).toEqual({ countries: 0, sections: 0, users: 0 });
    expect(res.body.byCountry).toEqual({});
    expect(res.body.bySection).toEqual({});
    expect(res.rawText).not.toContain('NaN');
  });

  test('T2-F31-04: Entity-ID isolation separates Topic A reads from Topic B and list reads @m5', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('statiso');
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const nlClient = await clientAs('delegateNL');

    const tA = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `StatA ${runId}`,
      content: '<p>A</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const tB = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `StatB ${runId}`,
      content: '<p>B</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });

    try {
      await nlClient.get(`/api/v1/topics/${tA.id}`);

      const since = encodeURIComponent(new Date(Date.now() - 3_600_000).toISOString());
      const to = encodeURIComponent(new Date(Date.now() + 3_600_000).toISOString());

      const sA = await adminClient.get<StatsBody>(
        `/api/v1/statistics?entityType=TOPICS&entityId=${tA.id}&since=${since}&to=${to}&granularity=HOURLY`,
      );
      const sB = await adminClient.get<StatsBody>(
        `/api/v1/statistics?entityType=TOPICS&entityId=${tB.id}&since=${since}&to=${to}&granularity=HOURLY`,
      );
      expect(sA.body.totals.users).toBe(1);
      expect(sB.body.totals.users).toBe(0);
    } finally {
      await adminClient.delete(`/api/v1/topics/${tA.id}`);
      await adminClient.delete(`/api/v1/topics/${tB.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F31-05: Excessive 10-year HOURLY range DoS guard returns 400 cleanly @m5 @security', async ({
    adminClient,
  }) => {
    const res = await adminClient.get(
      '/api/v1/statistics?entityType=TOPICS&since=2020-01-01T00:00:00Z&to=2030-01-01T00:00:00Z&granularity=HOURLY',
    );
    expect(res.status).toBe(400);
    assertCanonicalError(res);
  });
});
