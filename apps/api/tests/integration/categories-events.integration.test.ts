import type { GaEventDto, GaEventsListDto } from '@ga-app/shared';
import { createSessionCookie, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

describe('Categories & Events CRUD, Archiving, and 409 Conflict Guards (PG 18)', () => {
  let bundle: TestAppBundle;

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    bundle = await createTestAppBundle(dbUrl);
  });

  afterAll(async () => {
    await bundle.cleanup();
  });

  beforeEach(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
  });

  it('sorts alphabetically, hides archived unless ?all=true, and returns 409 CATEGORY_IN_USE when referenced by a topic', async () => {
    const admin = await createSessionCookie(bundle.prismaHandle.pool, 'admin');
    const headers = { Cookie: admin.cookieHeader, 'Content-Type': 'application/json' };

    const c1 = (await (
      await bundle.app.request('/api/v1/categories', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'Zeta Policy', color: 'ESNorange' }),
      })
    ).json()) as { id: string; name: string };

    const c2 = (await (
      await bundle.app.request('/api/v1/categories', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'Alpha Governance', color: 'ESNcyan' }),
      })
    ).json()) as { id: string; name: string };

    const list1 = (await (
      await bundle.app.request('/api/v1/categories', { headers: { Cookie: admin.cookieHeader } })
    ).json()) as { categories: Array<{ name: string }> };
    expect(list1.categories.map((c) => c.name)).toEqual(['Alpha Governance', 'Zeta Policy']);

    // Archive Zeta -> hidden by default, shown with ?all=true
    expect(
      (
        await bundle.app.request(`/api/v1/categories/${c1.id}/archive`, {
          method: 'POST',
          headers: { Cookie: admin.cookieHeader },
        })
      ).status,
    ).toBe(200);

    const activeOnly = (await (
      await bundle.app.request('/api/v1/categories', { headers: { Cookie: admin.cookieHeader } })
    ).json()) as { categories: Array<{ id: string }> };
    expect(activeOnly.categories.map((c) => c.id)).toEqual([c2.id]);

    const withAll = (await (
      await bundle.app.request('/api/v1/categories?all=true', {
        headers: { Cookie: admin.cookieHeader },
      })
    ).json()) as { categories: Array<{ id: string }> };
    expect(withAll.categories).toHaveLength(2);

    // Create event & topic referencing Alpha -> DELETE Alpha must return 409 CATEGORY_IN_USE
    const ev = (await (
      await bundle.app.request('/api/v1/events', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'Spring GA' }),
      })
    ).json()) as { id: string };

    await bundle.deps.prisma.topic.create({
      data: {
        name: 'Topic using Alpha',
        categoryId: c2.id,
        eventId: ev.id,
      },
    });

    const delInUse = await bundle.app.request(`/api/v1/categories/${c2.id}`, {
      method: 'DELETE',
      headers: { Cookie: admin.cookieHeader },
    });
    expect(delInUse.status).toBe(409);
    expect(((await delInUse.json()) as { error: { code: string } }).error.code).toBe(
      'CATEGORY_IN_USE',
    );

    // Unused Zeta deletes cleanly with 204
    const delUnused = await bundle.app.request(`/api/v1/categories/${c1.id}`, {
      method: 'DELETE',
      headers: { Cookie: admin.cookieHeader },
    });
    expect(delUnused.status).toBe(204);
  });

  it('returns 409 EVENT_IN_USE when event is referenced by a voting session, and 204 when unused', async () => {
    const admin = await createSessionCookie(bundle.prismaHandle.pool, 'admin');
    const headers = { Cookie: admin.cookieHeader, 'Content-Type': 'application/json' };

    const evUsed = (await (
      await bundle.app.request('/api/v1/events', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'Voting Event' }),
      })
    ).json()) as { id: string };

    const evFree = (await (
      await bundle.app.request('/api/v1/events', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'Unused Event' }),
      })
    ).json()) as { id: string };

    await bundle.deps.prisma.votingSession.create({
      data: {
        name: 'Board Election',
        type: 'FORM_SECRET',
        eventId: evUsed.id,
      },
    });

    const delUsed = await bundle.app.request(`/api/v1/events/${evUsed.id}`, {
      method: 'DELETE',
      headers: { Cookie: admin.cookieHeader },
    });
    expect(delUsed.status).toBe(409);
    expect(((await delUsed.json()) as { error: { code: string } }).error.code).toBe('EVENT_IN_USE');

    const delFree = await bundle.app.request(`/api/v1/events/${evFree.id}`, {
      method: 'DELETE',
      headers: { Cookie: admin.cookieHeader },
    });
    expect(delFree.status).toBe(204);
  });

  it('keeps the last day of an event after its first day', async () => {
    const admin = await apiAs(bundle, 'admin');
    const days = { startsOn: '2027-01-12', endsOn: '2027-01-14' };
    const { id } = await expectOk(admin<GaEventDto>('POST', '/events', { name: 'GA', ...days }));
    const change = (input: object) =>
      admin<GaEventDto>('PUT', `/events/${id}`, { name: 'GA', ...input });
    expect(await expectOk(change({ place: 'Amsterdam' }))).toMatchObject({
      ...days,
      place: 'Amsterdam',
    });
    expect((await change({ endsOn: '2027-01-11' })).status).toBe(400);
    expect((await change({ startsOn: '2027-01-15' })).status).toBe(400);
  });

  it('shows the same event everywhere when nobody chose one', async () => {
    const admin = await apiAs(bundle, 'admin');
    const inDays = (days: number) =>
      new Date(Date.now() + days * 24 * 60 * 60_000).toISOString().slice(0, 10);
    const create = (name: string, startsOn: string | null) =>
      expectOk(admin<GaEventDto>('POST', '/events', { name, startsOn }));
    const goingOn = await create('Going on', inDays(-2));
    const next = await create('Next', inDays(150));
    await create('No date', null);
    // Working on the next agenda during an assembly used to move everybody to it
    await expectOk(admin('PUT', `/agenda/${goingOn.id}`, { isPublished: true }));
    await expectOk(admin('PUT', `/agenda/${next.id}`, { isPublished: true }));

    const { currentEventId } = await expectOk(admin<GaEventsListDto>('GET', '/events'));
    expect(currentEventId).toBe(goingOn.id);
    const nl = await apiAs(bundle, 'delegate_nl');
    for (const path of ['/agenda', '/proposals', '/delegations']) {
      const { event } = await expectOk(nl<{ event: { name: string } }>('GET', path));
      expect([path, event.name]).toEqual([path, 'Going on']);
    }
  });
});
