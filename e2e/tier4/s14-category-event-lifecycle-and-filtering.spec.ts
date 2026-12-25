import type { TopicDto, VotingSessionDto } from '../fixtures/index.js';
import {
  assertCanonicalError,
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createCategory,
  createEvent,
  createTopic,
  createVotingSession,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 4 — S14: Category & Event Lifecycle, Cross-Entity Filtering & 409 Conflict Guard', () => {
  test('S14: Multi-persona Admin & Delegate category/event filtering, 409 delete protection, and archive/unarchive @m4 @ui @a11y @zero-3p', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('s14');
    const delClient = await clientAs('delegateNL');

    const catA = await createCategory(adminClient, `S14CatA ${runId}`, 'ESNcyan');
    const catB = await createCategory(adminClient, `S14CatB ${runId}`, 'ESNpink');
    const evtA = await createEvent(adminClient, `S14EvtA ${runId}`);
    const evtB = await createEvent(adminClient, `S14EvtB ${runId}`);

    let topicAId: string | undefined;
    let topicBId: string | undefined;
    let sessionAId: string | undefined;

    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const adminPage = await adminCtx.newPage();
    const adminGuard = attachZeroThirdPartyGuard(adminPage);

    const delCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const delPage = await delCtx.newPage();
    const delGuard = attachZeroThirdPartyGuard(delPage);

    try {
      const topicA = await createTopic(adminClient, {
        type: 'STANDARD',
        name: `TopicAlpha ${runId}`,
        content: '<p>Alpha topic content</p>',
        categoryId: catA.id,
        eventId: evtA.id,
        publishedSince: new Date().toISOString(),
        subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
      });
      topicAId = topicA.id;

      const topicB = await createTopic(adminClient, {
        type: 'STANDARD',
        name: `TopicBeta ${runId}`,
        content: '<p>Beta topic content</p>',
        categoryId: catB.id,
        eventId: evtB.id,
        publishedSince: new Date().toISOString(),
        subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
      });
      topicBId = topicB.id;

      const sessionA = await createVotingSession(adminClient, {
        name: `VoteAlpha ${runId}`,
        description: 'Event A voting session',
        type: 'FORM_SECRET',
        isWeighted: false,
        eventId: evtA.id,
        publishedSince: new Date().toISOString(),
      });
      sessionAId = sessionA.id;

      // 409 conflict guards while referenced by topics/sessions
      const catConflict = await adminClient.delete(`/api/v1/categories/${catA.id}`);
      expect(catConflict.status).toBe(409);
      assertCanonicalError(catConflict);

      const evtConflict = await adminClient.delete(`/api/v1/events/${evtA.id}`);
      expect(evtConflict.status).toBe(409);
      assertCanonicalError(evtConflict);

      // Cross-entity filtering by categoryId and eventId
      const filteredTopics = await delClient.get<{ data?: TopicDto[]; topics?: TopicDto[] }>(
        `/api/v1/topics?categoryId=${catA.id}&eventId=${evtA.id}`,
      );
      expect(filteredTopics.status).toBe(200);
      const topicItems = filteredTopics.body.data ?? filteredTopics.body.topics ?? [];
      expect(topicItems.some((t) => t.id === topicA.id)).toBe(true);
      expect(topicItems.some((t) => t.id === topicB.id)).toBe(false);

      const filteredSessions = await delClient.get<{
        data?: VotingSessionDto[];
        sessions?: VotingSessionDto[];
      }>(`/api/v1/voting-sessions?eventId=${evtA.id}`);
      expect(filteredSessions.status).toBe(200);
      const sessionItems = filteredSessions.body.data ?? filteredSessions.body.sessions ?? [];
      expect(sessionItems.some((s) => s.id === sessionA.id)).toBe(true);

      // Admin UI check on Categories & Events configuration pages
      await loginViaCasUI(adminPage, PERSONAS.admin.id);
      await adminPage.goto(`${e2eEnv.baseUrl}/configurations/categories`);
      await expect(adminPage.getByText(`S14CatA ${runId}`)).toBeVisible();
      await assertWcagAA(adminPage, 'S14 Admin Categories');

      await adminPage.goto(`${e2eEnv.baseUrl}/configurations/events`);
      await expect(adminPage.getByText(`S14EvtA ${runId}`)).toBeVisible();
      await assertWcagAA(adminPage, 'S14 Admin Events');

      // Delegate mobile UI check on Topics list
      await loginViaCasUI(delPage, PERSONAS.delegateNL.id);
      await delPage.goto(`${e2eEnv.baseUrl}/topics/search`);
      await expect(delPage.getByText(`TopicAlpha ${runId}`)).toBeVisible();
      await assertWcagAA(delPage, 'S14 Topics Filter Mobile');
      expect(
        await delPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      ).toBe(true);

      // Archive and unarchive lifecycle on CatB and EvtB
      expect((await adminClient.post(`/api/v1/categories/${catB.id}/archive`)).status).toBe(200);
      expect((await adminClient.post(`/api/v1/categories/${catB.id}/unarchive`)).status).toBe(200);
      expect((await adminClient.post(`/api/v1/events/${evtB.id}/archive`)).status).toBe(200);
      expect((await adminClient.post(`/api/v1/events/${evtB.id}/unarchive`)).status).toBe(200);

      adminGuard.assertNoThirdPartyRequests();
      delGuard.assertNoThirdPartyRequests();
    } finally {
      adminGuard.detach();
      delGuard.detach();
      await adminCtx.close();
      await delCtx.close();
      if (sessionAId) await adminClient.delete(`/api/v1/voting-sessions/${sessionAId}`);
      if (topicAId) await adminClient.delete(`/api/v1/topics/${topicAId}`);
      if (topicBId) await adminClient.delete(`/api/v1/topics/${topicBId}`);
      await adminClient.delete(`/api/v1/categories/${catA.id}`);
      await adminClient.delete(`/api/v1/categories/${catB.id}`);
      await adminClient.delete(`/api/v1/events/${evtA.id}`);
      await adminClient.delete(`/api/v1/events/${evtB.id}`);
    }
  });
});
