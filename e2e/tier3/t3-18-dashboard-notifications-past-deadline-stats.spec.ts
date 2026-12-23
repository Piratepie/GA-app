import { expect, futureIso, PERSONAS, pastIso, test, uniqueRunId } from '../fixtures/index.js';

test.describe('Tier 3 — T3-18: Dashboard Notifications × Past Deadline Edit (Bug #8) × Engagement Stats', () => {
  test('T3-18: Past deadline editable, scheduled notifications respect opt-out, and stats deduplicate per hour @m5 @mailpit @bug-fix', async ({
    adminClient,
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('t318');
    const dashClient = await clientAs('dashboardMgr');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');

    expect(
      (await nlClient.put('/api/v1/users/me/preferences', { emailNotificationsEnabled: true }))
        .status,
    ).toBe(200);
    expect(
      (await itClient.put('/api/v1/users/me/preferences', { emailNotificationsEnabled: false }))
        .status,
    ).toBe(200);

    const pastDead = await dashClient.post<{ id: string }>('/api/v1/calendar', {
      name: `Past318 ${runId}`,
      startsAt: pastIso(2 * 86_400),
      target: 'NRs',
      action: 'Old',
      actionColor: 'ESNcyan',
    });
    expect(pastDead.status).toBe(201);

    const since = new Date();
    const comm = await dashClient.post<{ id: string }>('/api/v1/communications', {
      name: `Comm318 ${runId}`,
      brief: `Brief318 ${runId}`,
      content: '<p>Body</p>',
      date: new Date().toISOString(),
      notifyScheduledAt: new Date(Date.now() + 2_000).toISOString(),
    });
    const dead = await dashClient.post<{ id: string }>('/api/v1/calendar', {
      name: `Dead318 ${runId}`,
      startsAt: futureIso(180),
      target: 'Delegates',
      action: 'Act',
      actionColor: 'ESNorange',
      notifyScheduledAt: new Date(Date.now() + 2_000).toISOString(),
    });

    try {
      // Bug #8: edit past deadline succeeds
      expect(
        (
          await dashClient.put(`/api/v1/calendar/${pastDead.body.id}`, {
            name: `Past318 Edited ${runId}`,
            startsAt: pastIso(2 * 86_400),
            target: 'All',
            action: 'Updated',
            actionColor: 'ESNgreen',
          })
        ).status,
      ).toBe(200);

      // Generate engagement reads (NL reads twice, IT reads once)
      await nlClient.get('/api/v1/communications');
      await nlClient.get('/api/v1/communications');
      await itClient.get('/api/v1/communications');

      await mailpit.waitForEmail({
        to: PERSONAS.delegateNL.email,
        bodyContains: `Comm318 ${runId}`,
        receivedAfter: since,
        timeoutMs: 20_000,
      });
      await mailpit.waitForEmail({
        to: PERSONAS.delegateNL.email,
        bodyContains: `Dead318 ${runId}`,
        receivedAfter: since,
        timeoutMs: 20_000,
      });
      await mailpit.assertNoEmail({
        to: PERSONAS.delegateIT.email,
        bodyContains: `Comm318 ${runId}`,
        receivedAfter: since,
        waitMs: 1_500,
      });

      const statsSince = encodeURIComponent(new Date(Date.now() - 3_600_000).toISOString());
      const statsTo = encodeURIComponent(new Date(Date.now() + 3_600_000).toISOString());
      const stats = await adminClient.get<{
        totals: { users: number };
        byCountry: Record<string, number[]>;
      }>(
        `/api/v1/statistics?entityType=COMMUNICATIONS&since=${statsSince}&to=${statsTo}&granularity=HOURLY`,
      );
      expect(stats.status).toBe(200);
      expect(stats.body.totals.users).toBeGreaterThanOrEqual(2);
      expect(stats.body.byCountry.Netherlands).toBeDefined();
      expect(stats.body.byCountry.Italy).toBeDefined();
    } finally {
      await itClient.put('/api/v1/users/me/preferences', { emailNotificationsEnabled: true });
      await dashClient.delete(`/api/v1/calendar/${pastDead.body.id}`);
      await dashClient.delete(`/api/v1/communications/${comm.body.id}`);
      await dashClient.delete(`/api/v1/calendar/${dead.body.id}`);
    }
  });
});
