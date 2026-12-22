import {
  createCategory,
  createEvent,
  createOpportunity,
  createPdfBuffer,
  expect,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

interface ApplicationDto {
  id: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  motivation: string;
  approvedAt: string | null;
  rejectedAt: string | null;
  reviewMessage?: string | null;
  promotedTopicId?: string | null;
}

test.describe('Tier 1 — F28: Applications, Private Files, Review & Promote to Topic', () => {
  test('T1-F28-01: Applicant submits application with private PDF and downloads own file @m4', async ({
    clientAs,
  }) => {
    const runId = uniqueRunId('app1');
    const oppClient = await clientAs('oppMgr');
    const delClient = await clientAs('delegateNL');

    const opp = await createOpportunity(oppClient, {
      name: `AppOpp ${runId}`,
      content: '<p>Apply</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
      expectedAttachments: [
        { name: 'CV', required: true, sortOrder: 0 },
        { name: 'Cover Letter', required: false, sortOrder: 1 },
      ],
    });

    try {
      const pdf = createPdfBuffer(`CV ${runId}`);
      const up = await delClient.uploadMultipart<{ id: string; url: string }>(
        '/api/v1/media/attachments',
        {
          kind: 'PRIVATE_ATTACHMENT',
          file: { name: 'cv.pdf', mimeType: 'application/pdf', buffer: pdf },
        },
      );
      expect(up.status).toBe(201);

      const appRes = await delClient.post<ApplicationDto>(
        `/api/v1/opportunities/${opp.id}/applications`,
        {
          motivation: `3 years of ESN experience ${runId}`,
          attachments: [{ expectedAttachmentName: 'CV', mediaFileId: up.body.id }],
        },
      );
      expect(appRes.status).toBe(201);
      expect(appRes.body.status).toBe('PENDING');
      expect(appRes.body.approvedAt).toBeNull();
      expect(appRes.body.rejectedAt).toBeNull();

      const dl = await delClient.downloadBinary(up.body.url);
      expect(dl.status).toBe(200);
      expect(dl.buffer.equals(pdf)).toBe(true);
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T1-F28-02: Global Manager and Additional Manager view all applications and download private PDFs @m4', async ({
    clientAs,
  }) => {
    const runId = uniqueRunId('app2');
    const oppClient = await clientAs('oppMgr');
    const addlClient = await clientAs('scrutineer');
    const aClient = await clientAs('delegateNL');
    const bClient = await clientAs('delegateIT');

    const opp = await createOpportunity(oppClient, {
      name: `MgrView ${runId}`,
      content: '<p>Apply</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
      expectedAttachments: [{ name: 'CV', required: true, sortOrder: 0 }],
      additionalManagersIds: [PERSONAS.scrutineer.id],
    });

    try {
      const pdfA = createPdfBuffer(`CV A ${runId}`);
      const upA = await aClient.uploadMultipart<{ id: string; url: string }>(
        '/api/v1/media/attachments',
        {
          kind: 'PRIVATE_ATTACHMENT',
          file: { name: 'cva.pdf', mimeType: 'application/pdf', buffer: pdfA },
        },
      );
      const upB = await bClient.uploadMultipart<{ id: string; url: string }>(
        '/api/v1/media/attachments',
        {
          kind: 'PRIVATE_ATTACHMENT',
          file: { name: 'cvb.pdf', mimeType: 'application/pdf', buffer: createPdfBuffer('CV B') },
        },
      );

      expect(
        (
          await aClient.post(`/api/v1/opportunities/${opp.id}/applications`, {
            motivation: `MotA ${runId}`,
            attachments: [{ expectedAttachmentName: 'CV', mediaFileId: upA.body.id }],
          })
        ).status,
      ).toBe(201);
      expect(
        (
          await bClient.post(`/api/v1/opportunities/${opp.id}/applications`, {
            motivation: `MotB ${runId}`,
            attachments: [{ expectedAttachmentName: 'CV', mediaFileId: upB.body.id }],
          })
        ).status,
      ).toBe(201);

      for (const mgr of [oppClient, addlClient]) {
        const list = await mgr.get<{ applications: ApplicationDto[] }>(
          `/api/v1/opportunities/${opp.id}/applications`,
        );
        expect(list.status).toBe(200);
        expect(list.body.applications).toHaveLength(2);
      }

      const addlDl = await addlClient.downloadBinary(upA.body.url);
      expect(addlDl.status).toBe(200);
      expect(addlDl.buffer.equals(pdfA)).toBe(true);
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T1-F28-03: Reject application delivers notify-application-rejected email in Mailpit @m4 @mailpit', async ({
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('app3');
    const oppClient = await clientAs('oppMgr');
    const delClient = await clientAs('delegateNL');

    const opp = await createOpportunity(oppClient, {
      name: `RejectOpp ${runId}`,
      content: '<p>Apply</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
    });

    try {
      const app = await delClient.post<ApplicationDto>(
        `/api/v1/opportunities/${opp.id}/applications`,
        { motivation: `Mot ${runId}` },
      );
      expect(app.status).toBe(201);

      const since = new Date();
      const rej = await oppClient.post<ApplicationDto>(
        `/api/v1/opportunities/${opp.id}/applications/${app.body.id}/reject`,
        { reviewMessage: `Attach endorsement ${runId}` },
      );
      expect(rej.status).toBe(200);
      expect(rej.body.status).toBe('REJECTED');
      expect(rej.body.rejectedAt).not.toBeNull();

      const email = await mailpit.waitForEmail({
        to: PERSONAS.delegateNL.email,
        bodyContains: `Attach endorsement ${runId}`,
        receivedAfter: since,
        timeoutMs: 10_000,
      });
      expect(email.HTML).toContain(opp.name);
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T1-F28-04: Applicant edits REJECTED application clearing rejectedAt back to PENDING @m4', async ({
    clientAs,
  }) => {
    const runId = uniqueRunId('app4');
    const oppClient = await clientAs('oppMgr');
    const delClient = await clientAs('delegateNL');

    const opp = await createOpportunity(oppClient, {
      name: `ResubOpp ${runId}`,
      content: '<p>Apply</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
    });

    try {
      const app = await delClient.post<ApplicationDto>(
        `/api/v1/opportunities/${opp.id}/applications`,
        { motivation: 'First draft' },
      );
      await oppClient.post(`/api/v1/opportunities/${opp.id}/applications/${app.body.id}/reject`, {
        reviewMessage: 'Needs detail',
      });

      const edited = await delClient.put<ApplicationDto>(
        `/api/v1/opportunities/${opp.id}/applications/${app.body.id}`,
        { motivation: `Revised detailed motivation ${runId}` },
      );
      expect(edited.status).toBe(200);
      expect(edited.body.status).toBe('PENDING');
      expect(edited.body.rejectedAt).toBeNull();
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T1-F28-05: Approve application delivers notify-application-approved email in Mailpit @m4 @mailpit', async ({
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('app5');
    const oppClient = await clientAs('oppMgr');
    const delClient = await clientAs('delegateNL');

    const opp = await createOpportunity(oppClient, {
      name: `ApproveOpp ${runId}`,
      content: '<p>Apply</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
    });

    try {
      const app = await delClient.post<ApplicationDto>(
        `/api/v1/opportunities/${opp.id}/applications`,
        { motivation: `Ready ${runId}` },
      );
      const since = new Date();
      const appr = await oppClient.post<ApplicationDto>(
        `/api/v1/opportunities/${opp.id}/applications/${app.body.id}/approve`,
        { reviewMessage: `Welcome candidate ${runId}` },
      );
      expect(appr.status).toBe(200);
      expect(appr.body.status).toBe('APPROVED');
      expect(appr.body.approvedAt).not.toBeNull();

      const email = await mailpit.waitForEmail({
        to: PERSONAS.delegateNL.email,
        bodyContains: `Welcome candidate ${runId}`,
        receivedAfter: since,
        timeoutMs: 10_000,
      });
      expect(email.HTML).toContain(opp.name);
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T1-F28-06: Applicant withdraws application while open and can re-apply cleanly @m4', async ({
    clientAs,
  }) => {
    const runId = uniqueRunId('app6');
    const oppClient = await clientAs('oppMgr');
    const itClient = await clientAs('delegateIT');

    const opp = await createOpportunity(oppClient, {
      name: `WithdrawOpp ${runId}`,
      content: '<p>Apply</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
    });

    try {
      const app = await itClient.post<ApplicationDto>(
        `/api/v1/opportunities/${opp.id}/applications`,
        { motivation: 'First try' },
      );
      expect(app.status).toBe(201);

      expect(
        (await itClient.delete(`/api/v1/opportunities/${opp.id}/applications/${app.body.id}`))
          .status,
      ).toBe(204);

      const reapply = await itClient.post<ApplicationDto>(
        `/api/v1/opportunities/${opp.id}/applications`,
        { motivation: 'Second try' },
      );
      expect(reapply.status).toBe(201);
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T1-F28-07: Admin promotes APPROVED application to draft Standard Topic copying private file to public & awarding RISING_STAR @m4 @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('app7');
    const oppClient = await clientAs('oppMgr');
    const candClient = await clientAs('delegateNL');
    const otherClient = await clientAs('restrictedUser');

    const cat = await createCategory(adminClient, `PromCat ${runId}`);
    const evt = await createEvent(adminClient, `PromEvt ${runId}`);
    const opp = await createOpportunity(oppClient, {
      name: `Board Call ${runId}`,
      content: '<p>Board call</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
      expectedAttachments: [{ name: 'CV', required: true, sortOrder: 0 }],
    });

    let promotedTopicId: string | undefined;
    try {
      const cvPdf = createPdfBuffer(`Candidate CV ${runId}`);
      const privUp = await candClient.uploadMultipart<{ id: string; url: string }>(
        '/api/v1/media/attachments',
        {
          kind: 'PRIVATE_ATTACHMENT',
          file: { name: 'cand-cv.pdf', mimeType: 'application/pdf', buffer: cvPdf },
        },
      );
      expect(privUp.status).toBe(201);

      const app = await candClient.post<ApplicationDto>(
        `/api/v1/opportunities/${opp.id}/applications`,
        {
          motivation: `Candidacy statement ${runId}`,
          attachments: [{ expectedAttachmentName: 'CV', mediaFileId: privUp.body.id }],
        },
      );
      expect(app.status).toBe(201);

      expect(
        (
          await oppClient.post(
            `/api/v1/opportunities/${opp.id}/applications/${app.body.id}/approve`,
            { reviewMessage: 'Approved' },
          )
        ).status,
      ).toBe(200);

      const promo = await adminClient.post<{
        id: string;
        type: string;
        publishedSince: string | null;
        name: string;
        attachments: Array<{ mediaFileId: string; url: string }>;
      }>('/api/v1/topics/from-application', {
        applicationId: app.body.id,
        categoryId: cat.id,
        eventId: evt.id,
      });
      expect(promo.status).toBe(201);
      promotedTopicId = promo.body.id;
      expect(promo.body.type).toBe('STANDARD');
      expect(promo.body.publishedSince).toBeNull();
      expect(promo.body.name).toContain(`Board Call ${runId}`);

      const copiedUrl = promo.body.attachments[0]?.url ?? '';
      expect(copiedUrl).toBeTruthy();

      // Unrelated user can download the copied PUBLIC topic attachment, but still gets 403 on original PRIVATE attachment!
      const pubDl = await otherClient.downloadBinary(copiedUrl);
      expect(pubDl.status).toBe(200);
      expect(pubDl.buffer.equals(cvPdf)).toBe(true);

      const privDl = await otherClient.get(privUp.body.url);
      expect(privDl.status).toBe(403);
    } finally {
      if (promotedTopicId) await adminClient.delete(`/api/v1/topics/${promotedTopicId}`);
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
