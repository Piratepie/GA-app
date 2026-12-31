import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createCategory,
  createEvent,
  createTopic,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 4 — S13: Mobile Delegate Plenary Journey Across Live Wall & Voting UI', () => {
  test('S13: Mobile 390x844 delegate switches from live wall Q&A to casting statutory vote with zero overflow & WCAG 2.1 AA @m3 @ui @a11y @zero-3p', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('s13');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');

    const cat = await createCategory(adminClient, `S13Cat ${runId}`);
    const evt = await createEvent(adminClient, `S13Evt ${runId}`);
    let topicId: string | undefined;
    let sessionId: string | undefined;

    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const mobilePage = await mobileCtx.newPage();
    const mobileGuard = attachZeroThirdPartyGuard(mobilePage);

    try {
      const topic = await createTopic(adminClient, {
        type: 'LIVE',
        name: `MobilePlenary ${runId}`,
        content: '<p>Plenary Q&amp;A live wall</p>',
        categoryId: cat.id,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        mustBeSigned: false,
        appreciations: true,
      });
      topicId = topic.id;
      expect(topic.closedAt).not.toBeNull();
      expect((await adminClient.post(`/api/v1/topics/${topic.id}/open`)).status).toBe(200);

      const session = await createVotingSession(adminClient, {
        name: `MobileMotion ${runId}`,
        description: 'Plenary procedural motion',
        type: 'FORM_SECRET',
        isWeighted: false,
        eventId: evt.id,
        publishedSince: new Date().toISOString(),
        scrutineers: [PERSONAS.scrutineer.id],
      });
      sessionId = session.id;

      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [
              {
                text: `Adopt Agenda ${runId}`,
                majorityType: 'SIMPLE',
                options: ['Approve', 'Reject'],
              },
            ],
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `NL-${runId}`,
                label: `ESN NL ${runId}`,
                weight: 1,
                holderUserId: PERSONAS.delegateNL.id,
              },
              {
                voterIdentifier: `IT-${runId}`,
                label: `ESN IT ${runId}`,
                weight: 1,
                holderUserId: PERSONAS.delegateIT.id,
              },
            ],
          })
        ).status,
      ).toBe(201);
      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
            endsAt: futureIso(20),
            timezone: 'Europe/Brussels',
            sendOpenEmail: false,
          })
        ).status,
      ).toBe(200);

      await loginAs(mobilePage, PERSONAS.delegateNL.id);
      await mobilePage.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/live`);
      await expect(mobilePage.getByText(`MobilePlenary ${runId}`)).toBeVisible();
      await assertWcagAA(mobilePage, 'S13 Mobile Live Wall');
      expect(
        await mobilePage.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
      ).toBe(true);

      const liveQ = await itClient.post<{ id: string }>(`/api/v1/topics/${topic.id}/messages`, {
        type: 'QUESTION',
        summary: `Point of info ${runId}`,
        text: 'Clarification on timeline',
        anonymous: false,
      });
      expect(liveQ.status).toBe(201);
      await expect(mobilePage.getByText(`Point of info ${runId}`)).toBeVisible({ timeout: 2_000 });

      expect(
        (await nlClient.post(`/api/v1/topics/${topic.id}/messages/${liveQ.body.id}/upvotes`))
          .status,
      ).toBe(201);

      const appreciation = await nlClient.post<{ id: string }>(
        `/api/v1/topics/${topic.id}/messages`,
        {
          type: 'APPRECIATION',
          text: `Great chairing ${runId}`,
          anonymous: false,
        },
      );
      expect(appreciation.status).toBe(201);
      await mobilePage.getByRole('tab', { name: 'Appreciations' }).click();
      await expect(mobilePage.getByText(`Great chairing ${runId}`)).toBeVisible({ timeout: 2_000 });

      await mobilePage.goto(`${e2eEnv.baseUrl}/voting/${session.id}`);
      await expect(mobilePage.getByRole('group', { name: `Adopt Agenda ${runId}` })).toBeVisible();
      await assertWcagAA(mobilePage, 'S13 Mobile Voting Ballot');
      expect(
        await mobilePage.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
      ).toBe(true);

      await mobilePage.getByRole('radio', { name: 'Approve' }).click();
      await mobilePage.getByRole('button', { name: /submit/i }).click();
      await mobilePage
        .getByRole('dialog')
        .getByRole('button', { name: /confirm|submit/i })
        .click();
      await expect(mobilePage.getByText(/your vote was recorded/i)).toBeVisible();

      mobileGuard.assertNoThirdPartyRequests();
    } finally {
      mobileGuard.detach();
      await mobileCtx.close();
      if (sessionId) await deleteVotingSession(adminClient, sessionId);
      if (topicId) await adminClient.delete(`/api/v1/topics/${topicId}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
