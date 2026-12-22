import {
  createOpportunity,
  createPdfBuffer,
  createVotingSession,
  expect,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 3 — T3-21: Scoped Additional Manager & Scoped Voting Scrutineer Isolation', () => {
  test('T3-21: Scoped permissions grant access ONLY to assigned Opportunity/VotingSession and return 403 elsewhere (Bug #1) @m4 @invariant @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('t321');
    const addlClient = await clientAs('delegateIT');
    const scrutClient = await clientAs('scrutineer');
    const candClient = await clientAs('delegateNL');

    const o1 = await createOpportunity(adminClient, {
      name: `O1 ${runId}`,
      content: '<p>Assigned</p>',
      contactEmail: 'e@esn.test',
      publishedSince: new Date().toISOString(),
      additionalManagersIds: [PERSONAS.delegateIT.id],
    });
    const o2 = await createOpportunity(adminClient, {
      name: `O2 ${runId}`,
      content: '<p>Unassigned</p>',
      contactEmail: 'e@esn.test',
      publishedSince: new Date().toISOString(),
      additionalManagersIds: [],
    });

    const v1 = await createVotingSession(adminClient, {
      name: `V1 ${runId}`,
      type: 'IMMEDIATE',
      isWeighted: false,
      scrutineers: [PERSONAS.scrutineer.id],
    });
    const v2 = await createVotingSession(adminClient, {
      name: `V2 ${runId}`,
      type: 'IMMEDIATE',
      isWeighted: false,
      scrutineers: [],
    });

    try {
      const priv = await candClient.uploadMultipart<{ id: string; url: string }>(
        '/api/v1/media/attachments',
        {
          kind: 'PRIVATE_ATTACHMENT',
          file: { name: 'cv.pdf', mimeType: 'application/pdf', buffer: createPdfBuffer('CV') },
        },
      );
      const a1 = await candClient.post<{ id: string }>(
        `/api/v1/opportunities/${o1.id}/applications`,
        {
          motivation: 'For O1',
          attachments: [{ expectedAttachmentName: 'CV', mediaFileId: priv.body.id }],
        },
      );
      const a2 = await candClient.post<{ id: string }>(
        `/api/v1/opportunities/${o2.id}/applications`,
        {
          motivation: 'For O2',
        },
      );

      // addlClient allowed on O1, blocked on O2
      expect((await addlClient.get(`/api/v1/opportunities/${o1.id}/applications`)).status).toBe(
        200,
      );
      expect(
        (
          await addlClient.post(
            `/api/v1/opportunities/${o1.id}/applications/${a1.body.id}/approve`,
            {
              reviewMessage: 'OK',
            },
          )
        ).status,
      ).toBe(200);
      expect(
        (
          await addlClient.post(
            `/api/v1/opportunities/${o2.id}/applications/${a2.body.id}/approve`,
            {
              reviewMessage: 'Forbidden',
            },
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await addlClient.post('/api/v1/opportunities', {
            name: 'No',
            content: '<p>No</p>',
            contactEmail: 'e@esn.test',
          })
        ).status,
      ).toBe(403);

      // scrutClient allowed on V1, blocked on V2 (Bug #1)
      expect((await scrutClient.get(`/api/v1/voting-sessions/${v1.id}`)).status).toBe(200);
      expect([403, 404]).toContain(
        (await scrutClient.get(`/api/v1/voting-sessions/${v2.id}`)).status,
      );
      expect(
        (
          await scrutClient.post(`/api/v1/voting-sessions/${v2.id}/immediate-results`, {
            publish: true,
            participantSeatIds: [],
            ballotCounts: [],
          })
        ).status,
      ).toBe(403);
    } finally {
      await adminClient.delete(`/api/v1/opportunities/${o1.id}`);
      await adminClient.delete(`/api/v1/opportunities/${o2.id}`);
      await adminClient.delete(`/api/v1/voting-sessions/${v1.id}`);
      await adminClient.delete(`/api/v1/voting-sessions/${v2.id}`);
    }
  });
});
