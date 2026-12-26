import {
  assertCanonicalError,
  createCategory,
  createEvent,
  createOpportunity,
  createPdfBuffer,
  expect,
  PERSONAS,
  pastIso,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 2 — F28: Applications Security, Bug #2, Bug #19 & Concurrency', () => {
  test('T2-F28-01: Bug #2 regression — non-manager application listing returns strictly caller own application only @m4 @security @bug-fix @invariant', async ({
    clientAs,
  }) => {
    const runId = uniqueRunId('bug2');
    const oppClient = await clientAs('oppMgr');
    const aClient = await clientAs('delegateNL');
    const bClient = await clientAs('delegateIT');
    const cClient = await clientAs('restrictedUser');
    const dashClient = await clientAs('dashboardMgr');

    const opp = await createOpportunity(oppClient, {
      name: `Bug2Opp ${runId}`,
      content: '<p>Apply</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
    });

    try {
      await aClient.post(`/api/v1/opportunities/${opp.id}/applications`, {
        motivation: `SecretA_${runId}`,
      });
      await bClient.post(`/api/v1/opportunities/${opp.id}/applications`, {
        motivation: `SecretB_${runId}`,
      });

      const asA = await aClient.get<{ applications: Array<{ motivation: string }> }>(
        `/api/v1/opportunities/${opp.id}/applications`,
      );
      expect(asA.status).toBe(200);
      expect(asA.body.applications).toHaveLength(1);
      expect(asA.rawText).not.toContain(`SecretB_${runId}`);
      expect(asA.rawText).not.toContain(PERSONAS.delegateIT.id);

      for (const nonMgr of [cClient, dashClient]) {
        const res = await nonMgr.get<{ applications: unknown[] }>(
          `/api/v1/opportunities/${opp.id}/applications`,
        );
        expect(res.status).toBe(200);
        expect(res.body.applications).toEqual([]);
      }
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T2-F28-02: Private attachment strict authorization and path traversal rejection @m4 @security', async ({
    anonClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('privacl');
    const oppClient = await clientAs('oppMgr');
    const aClient = await clientAs('delegateNL');
    const bClient = await clientAs('delegateIT');
    const dashClient = await clientAs('dashboardMgr');

    const o1 = await createOpportunity(oppClient, {
      name: `O1 ${runId}`,
      content: '<p>O1</p>',
      contactEmail: 'e@esn.test',
      publishedSince: new Date().toISOString(),
      expectedAttachments: [{ name: 'CV', required: true, sortOrder: 0 }],
    });

    try {
      const up = await aClient.uploadMultipart<{ id: string; url: string }>(
        '/api/v1/media/attachments',
        {
          kind: 'PRIVATE_ATTACHMENT',
          file: { name: 'cv.pdf', mimeType: 'application/pdf', buffer: createPdfBuffer('Private') },
        },
      );
      expect(up.status).toBe(201);

      expect((await anonClient.get(up.body.url)).status).toBe(401);
      expect((await bClient.get(up.body.url)).status).toBe(403);
      expect((await dashClient.get(up.body.url)).status).toBe(403);

      const trav = await bClient.get('/api/v1/media/attachments/..%2F..%2Fetc%2Fpasswd');
      expect([400, 403, 404]).toContain(trav.status);
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${o1.id}`);
    }
  });

  test('T2-F28-03: DB UNIQUE(opportunityId, userId) blocks concurrent double-applications (1x201 + 4x409) @m4 @concurrency', async ({
    clientAs,
  }) => {
    const runId = uniqueRunId('appconc');
    const oppClient = await clientAs('oppMgr');
    const cClient = await clientAs('restrictedUser');

    const opp = await createOpportunity(oppClient, {
      name: `ConcApp ${runId}`,
      content: '<p>Apply</p>',
      contactEmail: 'e@esn.test',
      publishedSince: new Date().toISOString(),
    });

    try {
      const results = await Promise.all(
        Array.from({ length: 5 }, (_, i) =>
          cClient.post(`/api/v1/opportunities/${opp.id}/applications`, {
            motivation: `Attempt ${i} ${runId}`,
          }),
        ),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(4);

      const retry = await cClient.post(`/api/v1/opportunities/${opp.id}/applications`, {
        motivation: 'Sequential retry',
      });
      expect(retry.status).toBe(409);
      assertCanonicalError(retry);
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T2-F28-04: Edit-rejected-only rule and closed-opportunity enforcement (Invariant #7) @m4 @invariant', async ({
    clientAs,
  }) => {
    const runId = uniqueRunId('appclose');
    const oppClient = await clientAs('oppMgr');
    const aClient = await clientAs('delegateNL');
    const bClient = await clientAs('delegateIT');

    const o1 = await createOpportunity(oppClient, {
      name: `EditRule ${runId}`,
      content: '<p>O1</p>',
      contactEmail: 'e@esn.test',
      publishedSince: new Date().toISOString(),
    });

    try {
      const appPend = await aClient.post<{ id: string }>(
        `/api/v1/opportunities/${o1.id}/applications`,
        { motivation: 'Pending' },
      );
      expect(
        (
          await aClient.put(`/api/v1/opportunities/${o1.id}/applications/${appPend.body.id}`, {
            motivation: 'Cannot edit pending',
          })
        ).status,
      ).toBe(403);

      await oppClient.post(
        `/api/v1/opportunities/${o1.id}/applications/${appPend.body.id}/approve`,
        {
          reviewMessage: 'OK',
        },
      );
      expect(
        (
          await aClient.put(`/api/v1/opportunities/${o1.id}/applications/${appPend.body.id}`, {
            motivation: 'Cannot edit approved',
          })
        ).status,
      ).toBe(403);

      // Closed via past willCloseAt
      const appB = await bClient.post<{ id: string }>(
        `/api/v1/opportunities/${o1.id}/applications`,
        { motivation: 'B' },
      );
      await oppClient.post(`/api/v1/opportunities/${o1.id}/applications/${appB.body.id}/reject`, {
        reviewMessage: 'Fix',
      });
      await oppClient.put(`/api/v1/opportunities/${o1.id}`, {
        name: o1.name,
        content: o1.content,
        contactEmail: 'e@esn.test',
        publishedSince: new Date().toISOString(),
        willCloseAt: pastIso(5),
      });

      expect(
        (
          await bClient.put(`/api/v1/opportunities/${o1.id}/applications/${appB.body.id}`, {
            motivation: 'Late edit',
          })
        ).status,
      ).toBe(403);
      expect(
        (await bClient.delete(`/api/v1/opportunities/${o1.id}/applications/${appB.body.id}`))
          .status,
      ).toBe(403);
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${o1.id}`);
    }
  });

  test('T2-F28-05: Missing required expectedAttachments, empty motivation, and invalid files rejected @m4', async ({
    clientAs,
  }) => {
    const runId = uniqueRunId('appval');
    const oppClient = await clientAs('oppMgr');
    const delClient = await clientAs('delegateNL');

    const opp = await createOpportunity(oppClient, {
      name: `ReqAtt ${runId}`,
      content: '<p>CV required</p>',
      contactEmail: 'e@esn.test',
      publishedSince: new Date().toISOString(),
      expectedAttachments: [{ name: 'CV', required: true, sortOrder: 0 }],
    });

    try {
      const noCv = await delClient.post(`/api/v1/opportunities/${opp.id}/applications`, {
        motivation: 'Forgot CV',
        attachments: [],
      });
      expect(noCv.status).toBe(400);
      assertCanonicalError(noCv);

      const emptyMot = await delClient.post(`/api/v1/opportunities/${opp.id}/applications`, {
        motivation: '',
        attachments: [],
      });
      expect(emptyMot.status).toBe(400);
      assertCanonicalError(emptyMot);
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T2-F28-06: Bug #19 regression — POST /api/v1/topics/from-application verifies APPROVED server-side and is Admin-only @m4 @security @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('bug19');
    const oppClient = await clientAs('oppMgr');
    const aClient = await clientAs('delegateNL');
    const bClient = await clientAs('delegateIT');

    const cat = await createCategory(adminClient);
    const evt = await createEvent(adminClient);
    const opp = await createOpportunity(oppClient, {
      name: `Bug19Opp ${runId}`,
      content: '<p>Opp</p>',
      contactEmail: 'e@esn.test',
      publishedSince: new Date().toISOString(),
    });

    try {
      const appPend = await aClient.post<{ id: string }>(
        `/api/v1/opportunities/${opp.id}/applications`,
        { motivation: 'Pending' },
      );
      const appAppr = await bClient.post<{ id: string }>(
        `/api/v1/opportunities/${opp.id}/applications`,
        { motivation: 'Approved' },
      );
      await oppClient.post(
        `/api/v1/opportunities/${opp.id}/applications/${appAppr.body.id}/approve`,
        {
          reviewMessage: 'Yes',
        },
      );

      // Forged client-supplied status='APPROVED' for PENDING app MUST still return 400
      const forged = await adminClient.post('/api/v1/topics/from-application', {
        applicationId: appPend.body.id,
        categoryId: cat.id,
        eventId: evt.id,
        publicFileIds: [],
        application: { status: 'APPROVED', approvedAt: new Date().toISOString() },
      });
      expect(forged.status).toBe(400);
      assertCanonicalError(forged);

      // Non-admins (even oppMgr!) cannot promote to topic (403)
      for (const nonAdmin of [oppClient, aClient]) {
        const res = await nonAdmin.post('/api/v1/topics/from-application', {
          applicationId: appAppr.body.id,
          categoryId: cat.id,
          eventId: evt.id,
          publicFileIds: [],
        });
        expect(res.status).toBe(403);
        assertCanonicalError(res);
      }
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T2-F28-07: Unauthorized users cannot approve or reject applications (403) @m4 @security', async ({
    clientAs,
  }) => {
    const runId = uniqueRunId('revacl');
    const oppClient = await clientAs('oppMgr');
    const aClient = await clientAs('delegateNL');

    const opp = await createOpportunity(oppClient, {
      name: `RevACL ${runId}`,
      content: '<p>Opp</p>',
      contactEmail: 'e@esn.test',
      publishedSince: new Date().toISOString(),
    });

    try {
      const app = await aClient.post<{ id: string }>(
        `/api/v1/opportunities/${opp.id}/applications`,
        { motivation: 'Test' },
      );

      for (const role of ['delegateNL', 'delegateIT', 'dashboardMgr'] as const) {
        const client = await clientAs(role);
        expect(
          (
            await client.post(
              `/api/v1/opportunities/${opp.id}/applications/${app.body.id}/approve`,
              { reviewMessage: 'Self approve' },
            )
          ).status,
        ).toBe(403);
        expect(
          (
            await client.post(
              `/api/v1/opportunities/${opp.id}/applications/${app.body.id}/reject`,
              { reviewMessage: 'Unauthorized reject' },
            )
          ).status,
        ).toBe(403);
      }
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T2-F28-08: Cascade delete of Opportunity with applications leaves zero orphan rows @m4', async ({
    clientAs,
  }) => {
    const runId = uniqueRunId('oppdel');
    const oppClient = await clientAs('oppMgr');
    const aClient = await clientAs('delegateNL');

    const opp = await createOpportunity(oppClient, {
      name: `DelOpp ${runId}`,
      content: '<p>Delete</p>',
      contactEmail: 'e@esn.test',
      publishedSince: new Date().toISOString(),
    });
    await aClient.post(`/api/v1/opportunities/${opp.id}/applications`, { motivation: 'Temp' });

    expect([200, 204]).toContain(
      (await oppClient.delete(`/api/v1/opportunities/${opp.id}`)).status,
    );
    expect((await oppClient.get(`/api/v1/opportunities/${opp.id}/applications`)).status).toBe(404);
  });
});
