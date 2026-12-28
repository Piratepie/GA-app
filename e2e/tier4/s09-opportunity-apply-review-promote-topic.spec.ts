import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createCategory,
  createEvent,
  createOpportunity,
  createPdfBuffer,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 4 — S09: Open Call Candidature Lifecycle: Apply, Review & Promote to Topic', () => {
  test('S09: Multi-persona opportunity application with private CV, reject/resubmit, approve, promote to public topic @m4 @a11y @zero-3p @mailpit @bug-fix', async ({
    adminClient,
    browser,
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('s09');
    const oppClient = await clientAs('oppMgr');
    const candClient = await clientAs('delegateIT');
    const nlClient = await clientAs('delegateNL');

    const cat = await createCategory(adminClient, `S09Cat ${runId}`);
    const evt = await createEvent(adminClient, `S09Evt ${runId}`);
    const opp = await createOpportunity(oppClient, {
      name: `Treasurer Call ${runId}`,
      content: '<p>Apply for Treasurer</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
      expectedAttachments: [{ name: 'CV', required: true, isPublic: true, sortOrder: 0 }],
    });

    const candCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const candPage = await candCtx.newPage();
    const candGuard = attachZeroThirdPartyGuard(candPage);

    const oppCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const oppPage = await oppCtx.newPage();
    const oppGuard = attachZeroThirdPartyGuard(oppPage);

    let promotedId: string | undefined;
    try {
      await loginAs(candPage, PERSONAS.delegateIT.id);
      await candPage.goto(`${e2eEnv.baseUrl}/opportunities/${opp.id}`);
      await expect(candPage.getByText(`Treasurer Call ${runId}`)).toBeVisible();
      await assertWcagAA(candPage, 'S09 Opportunity Apply Mobile');

      const cvPdf = createPdfBuffer(`Treasurer CV ${runId}`);
      const priv = await candClient.uploadMultipart<{ id: string; url: string }>(
        '/api/v1/media/attachments',
        {
          kind: 'PRIVATE_ATTACHMENT',
          file: { name: 'cv.pdf', mimeType: 'application/pdf', buffer: cvPdf },
        },
      );
      const app = await candClient.post<{ id: string }>(
        `/api/v1/opportunities/${opp.id}/applications`,
        {
          motivation: `Treasurer motivation ${runId}`,
          attachments: [
            { expectedAttachmentName: 'CV', mediaFileId: priv.body.id, isPublic: true },
          ],
        },
      );
      expect(app.status).toBe(201);

      // Bug #2: unrelated delegate sees zero applications
      expect(
        (
          await nlClient.get<{ applications: unknown[] }>(
            `/api/v1/opportunities/${opp.id}/applications`,
          )
        ).body.applications,
      ).toEqual([]);

      await loginAs(oppPage, PERSONAS.oppMgr.id);
      await oppPage.goto(`${e2eEnv.baseUrl}/opportunities/${opp.id}`);
      await assertWcagAA(oppPage, 'S09 Opportunity Manager View');

      const tRej = new Date();
      await oppClient.post(`/api/v1/opportunities/${opp.id}/applications/${app.body.id}/reject`, {
        reviewMessage: `Add financial summary ${runId}`,
      });
      await mailpit.waitForEmail({
        to: PERSONAS.delegateIT.email,
        bodyContains: `Add financial summary ${runId}`,
        receivedAfter: tRej,
      });

      await candClient.put(`/api/v1/opportunities/${opp.id}/applications/${app.body.id}`, {
        motivation: `Updated with financial summary ${runId}`,
        attachments: [{ expectedAttachmentName: 'CV', mediaFileId: priv.body.id, isPublic: true }],
      });

      const tAppr = new Date();
      await oppClient.post(`/api/v1/opportunities/${opp.id}/applications/${app.body.id}/approve`, {
        reviewMessage: `Approved for AGM ${runId}`,
      });
      await mailpit.waitForEmail({
        to: PERSONAS.delegateIT.email,
        bodyContains: `Approved for AGM ${runId}`,
        receivedAfter: tAppr,
      });

      const promo = await adminClient.post<{ id: string; attachments: Array<{ url: string }> }>(
        '/api/v1/topics/from-application',
        {
          applicationId: app.body.id,
          categoryId: cat.id,
          eventId: evt.id,
          publicFileIds: [priv.body.id],
        },
      );
      expect(promo.status).toBe(201);
      promotedId = promo.body.id;

      const pubDl = await nlClient.downloadBinary(promo.body.attachments[0]?.url ?? '');
      expect(pubDl.status).toBe(200);
      expect(pubDl.buffer.equals(cvPdf)).toBe(true);

      candGuard.assertNoThirdPartyRequests();
      oppGuard.assertNoThirdPartyRequests();
    } finally {
      candGuard.detach();
      oppGuard.detach();
      await candCtx.close();
      await oppCtx.close();
      if (promotedId) await adminClient.delete(`/api/v1/topics/${promotedId}`);
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
