import {
  assertCanonicalError,
  createCategory,
  createEvent,
  createTopic,
  createVotingSession,
  deleteVotingSession,
  expect,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 2 — F11: Categories & Events Negative & Security', () => {
  test('T2-F11-01: Permission matrix — non-admins can GET categories/events but get 403 on all writes; unauthenticated gets 401 @m1 @security @invariant', async ({
    adminClient,
    anonClient,
    clientAs,
  }) => {
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);

    try {
      expect((await anonClient.get('/api/v1/categories')).status).toBe(401);
      expect(
        (await anonClient.post('/api/v1/categories', { name: 'X', color: 'ESNcyan' })).status,
      ).toBe(401);
      expect((await anonClient.get('/api/v1/events')).status).toBe(401);
      expect((await anonClient.post('/api/v1/events', { name: 'X' })).status).toBe(401);

      for (const role of ['delegateNL', 'dashboardMgr', 'oppMgr', 'bannedUser'] as const) {
        const client = await clientAs(role);
        expect((await client.get('/api/v1/categories')).status).toBe(200);
        expect((await client.get('/api/v1/events')).status).toBe(200);

        expect(
          (await client.post('/api/v1/categories', { name: 'Forbidden', color: 'ESNcyan' })).status,
        ).toBe(403);
        expect(
          (await client.put(`/api/v1/categories/${cat.id}`, { name: 'Nope', color: 'ESNcyan' }))
            .status,
        ).toBe(403);
        expect((await client.post(`/api/v1/categories/${cat.id}/archive`)).status).toBe(403);
        expect((await client.delete(`/api/v1/categories/${cat.id}`)).status).toBe(403);

        expect((await client.post('/api/v1/events', { name: 'Forbidden' })).status).toBe(403);
        expect((await client.put(`/api/v1/events/${evt.id}`, { name: 'Nope' })).status).toBe(403);
        expect((await client.post(`/api/v1/events/${evt.id}/archive`)).status).toBe(403);
        expect((await client.delete(`/api/v1/events/${evt.id}`)).status).toBe(403);
      }
    } finally {
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F11-02: Invalid category color or blank category/event name is rejected with 400 @m1', async ({
    adminClient,
  }) => {
    const badColor = await adminClient.post('/api/v1/categories', {
      name: 'Bad Color',
      color: '#ff0000',
    });
    expect(badColor.status).toBe(400);
    assertCanonicalError(badColor);

    const blankCat = await adminClient.post('/api/v1/categories', {
      name: '   ',
      color: 'ESNcyan',
    });
    expect(blankCat.status).toBe(400);
    assertCanonicalError(blankCat);

    const blankEvt = await adminClient.post('/api/v1/events', { name: '' });
    expect(blankEvt.status).toBe(400);
    assertCanonicalError(blankEvt);
  });

  test('T2-F11-03: 409 EVENT_IN_USE guard blocks deleting an Event referenced by a Voting Session @m2 @invariant', async ({
    adminClient,
  }) => {
    const evt = await createEvent(adminClient, `GuardEvt ${uniqueRunId('ge')}`);
    const session = await createVotingSession(adminClient, {
      name: `GuardSession ${uniqueRunId('gs')}`,
      description: 'References event',
      type: 'FORM_SECRET',
      isWeighted: false,
      eventId: evt.id,
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      const delRes = await adminClient.delete(`/api/v1/events/${evt.id}`);
      expect(delRes.status).toBe(409);
      expect(assertCanonicalError(delRes).error.code).toBe('EVENT_IN_USE');

      expect((await adminClient.get(`/api/v1/events/${evt.id}`)).status).toBe(200);
    } finally {
      await deleteVotingSession(adminClient, session.id);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F11-04: 409 CATEGORY_IN_USE guard blocks deleting a Category referenced by a Topic @m4 @invariant', async ({
    adminClient,
  }) => {
    const cat = await createCategory(adminClient, `GuardCat ${uniqueRunId('gc')}`, 'ESNcyan');
    const evt = await createEvent(adminClient, `GuardEvtCat ${uniqueRunId('gec')}`);
    const topic = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `GuardTopic ${uniqueRunId('gt')}`,
      content: '<p>Topic</p>',
      categoryId: cat.id,
      eventId: evt.id,
      subjects: [{ type: 'USER', userId: PERSONAS.delegateNL.id }],
    });

    try {
      const delRes = await adminClient.delete(`/api/v1/categories/${cat.id}`);
      expect(delRes.status).toBe(409);
      expect(assertCanonicalError(delRes).error.code).toBe('CATEGORY_IN_USE');

      expect((await adminClient.get(`/api/v1/categories/${cat.id}`)).status).toBe(200);
    } finally {
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F11-05: Operating on non-existent category/event ID returns 404 @m1', async ({
    adminClient,
  }) => {
    for (const resource of ['categories', 'events'] as const) {
      const id = 'nonexistent-id-000';
      expect((await adminClient.get(`/api/v1/${resource}/${id}`)).status).toBe(404);
      expect(
        (
          await adminClient.put(
            `/api/v1/${resource}/${id}`,
            resource === 'categories' ? { name: 'X', color: 'ESNcyan' } : { name: 'X' },
          )
        ).status,
      ).toBe(404);
      expect((await adminClient.post(`/api/v1/${resource}/${id}/archive`)).status).toBe(404);
      expect((await adminClient.post(`/api/v1/${resource}/${id}/unarchive`)).status).toBe(404);
      expect((await adminClient.delete(`/api/v1/${resource}/${id}`)).status).toBe(404);
    }
  });

  test('T2-F11-06: Double archive and double unarchive on Category and Event are idempotent without 500 @m1', async ({
    adminClient,
  }) => {
    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    try {
      expect((await adminClient.post(`/api/v1/categories/${cat.id}/archive`)).status).toBe(200);
      expect((await adminClient.post(`/api/v1/categories/${cat.id}/archive`)).status).toBe(200);
      expect((await adminClient.post(`/api/v1/categories/${cat.id}/unarchive`)).status).toBe(200);
      expect((await adminClient.post(`/api/v1/categories/${cat.id}/unarchive`)).status).toBe(200);

      expect((await adminClient.post(`/api/v1/events/${evt.id}/archive`)).status).toBe(200);
      expect((await adminClient.post(`/api/v1/events/${evt.id}/archive`)).status).toBe(200);
      expect((await adminClient.post(`/api/v1/events/${evt.id}/unarchive`)).status).toBe(200);
      expect((await adminClient.post(`/api/v1/events/${evt.id}/unarchive`)).status).toBe(200);
    } finally {
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
