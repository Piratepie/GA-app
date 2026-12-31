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

test.describe('Tier 3 — T3-04: Opportunity -> Apply -> Reject/Approve -> Promote -> Q&A -> Badges -> Stats', () => {
  test('T3-04: End-to-end candidature pipeline across Opportunities, Topics, Mailpit, Badges, and Statistics @m5 @mailpit', async ({
    adminClient,
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('t304');
    const oppClient = await clientAs('oppMgr');
    const candClient = await clientAs('delegateIT');
    const nlClient = await clientAs('delegateNL');

    const cat = await createCategory(adminClient, `Cat304 ${runId}`);
    const evt = await createEvent(adminClient, `Evt304 ${runId}`);
    const opp = await createOpportunity(oppClient, {
      name: `Opp ${runId}`,
      content: '<p>Apply</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
      expectedAttachments: [{ name: 'CV', required: true, isPublic: true, sortOrder: 0 }],
    });

    let promotedTopicId: string | undefined;
    try {
      const pdf = createPdfBuffer(`CV ${runId}`);
      const priv = await candClient.uploadMultipart<{ id: string; url: string }>(
        '/api/v1/media/attachments',
        {
          kind: 'PRIVATE_ATTACHMENT',
          file: { name: 'cv.pdf', mimeType: 'application/pdf', buffer: pdf },
        },
      );
      expect(priv.status).toBe(201);

      const app = await candClient.post<{ id: string }>(
        `/api/v1/opportunities/${opp.id}/applications`,
        {
          motivation: `Initial motivation ${runId}`,
          attachments: [
            { expectedAttachmentName: 'CV', mediaFileId: priv.body.id, isPublic: true },
          ],
        },
      );
      expect(app.status).toBe(201);

      // Non-manager sees [] and gets 403 on private file
      expect(
        (
          await nlClient.get<{ applications: unknown[] }>(
            `/api/v1/opportunities/${opp.id}/applications`,
          )
        ).body.applications,
      ).toEqual([]);
      expect((await nlClient.get(priv.body.url)).status).toBe(403);

      // Reject + Mailpit -> Resubmit -> Approve + Mailpit
      const tRej = new Date();
      await oppClient.post(`/api/v1/opportunities/${opp.id}/applications/${app.body.id}/reject`, {
        reviewMessage: `Add experience ${runId}`,
      });
      await mailpit.waitForEmail({
        to: PERSONAS.delegateIT.email,
        bodyContains: `Add experience ${runId}`,
        receivedAfter: tRej,
      });

      await candClient.put(`/api/v1/opportunities/${opp.id}/applications/${app.body.id}`, {
        motivation: `Updated motivation ${runId}`,
        attachments: [{ expectedAttachmentName: 'CV', mediaFileId: priv.body.id, isPublic: true }],
      });

      const tAppr = new Date();
      await oppClient.post(`/api/v1/opportunities/${opp.id}/applications/${app.body.id}/approve`, {
        reviewMessage: `Welcome ${runId}`,
      });
      await mailpit.waitForEmail({
        to: PERSONAS.delegateIT.email,
        bodyContains: `Welcome ${runId}`,
        receivedAfter: tAppr,
      });

      // Promote to topic -> publish -> Q&A + emails -> badges + stats
      const promo = await adminClient.post<{
        id: string;
        attachments: Array<{ url: string }>;
      }>('/api/v1/topics/from-application', {
        applicationId: app.body.id,
        categoryId: cat.id,
        eventId: evt.id,
        publicFileIds: [priv.body.id],
      });
      expect(promo.status).toBe(201);
      promotedTopicId = promo.body.id;

      await adminClient.put(`/api/v1/topics/${promotedTopicId}`, {
        name: `Opp ${runId} - Marco`,
        content: `<p>Updated motivation ${runId}</p>`,
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
      });

      await nlClient.get(`/api/v1/topics/${promotedTopicId}`);
      const tQ = new Date();
      const q = await nlClient.post<{ id: string }>(`/api/v1/topics/${promotedTopicId}/posts`, {
        kind: 'QUESTION',
        summary: `First Q ${runId}`,
        text: 'Question body',
      });
      expect(q.status).toBe(201);
      await mailpit.waitForEmail({
        to: PERSONAS.delegateIT.email,
        bodyContains: `First Q ${runId}`,
        receivedAfter: tQ,
      });

      const tA = new Date();
      await candClient.post(`/api/v1/topics/${promotedTopicId}/posts`, {
        kind: 'ANSWER',
        parentId: q.body.id,
        text: `Candidate answer ${runId}`,
      });
      await mailpit.waitForEmail({
        to: PERSONAS.delegateNL.email,
        bodyContains: `First Q ${runId}`,
        receivedAfter: tA,
      });

      const candBadges = await candClient.get<{ badges: Array<{ badgeId: string }> }>(
        '/api/v1/users/me/badges',
      );
      expect(candBadges.body.badges.some((b) => b.badgeId === 'RISING_STAR')).toBe(true);

      const since = encodeURIComponent(new Date(Date.now() - 3_600_000).toISOString());
      const to = encodeURIComponent(new Date(Date.now() + 3_600_000).toISOString());
      const stats = await adminClient.get<{ totals: { users: number } }>(
        `/api/v1/statistics?entityType=TOPICS&entityId=${promotedTopicId}&since=${since}&to=${to}&granularity=HOURLY`,
      );
      expect(stats.status).toBe(200);
      expect(stats.body.totals.users).toBeGreaterThanOrEqual(1);
    } finally {
      if (promotedTopicId) await adminClient.delete(`/api/v1/topics/${promotedTopicId}`);
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
