import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createCategory,
  createEvent,
  createTopic,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 4 — S07: Plenary Live Wall + Full-Screen Projector Mode + Moderation & Ban', () => {
    test('S07: Multi-persona Live Wall across mobile delegates and 1920x1080 projector with SSE, anon moderation & ban @m3 @a11y @zero-3p @sse @invariant', async ({
      adminClient,
      browser,
      clientAs,
    }) => {
      const runId = uniqueRunId('s07');
      await withConfigBackup(adminClient, async () => {
        const cat = await createCategory(adminClient, `S07Cat ${runId}`);
        const evt = await createEvent(adminClient, `S07Evt ${runId}`);
        const topic = await createTopic(adminClient, {
          type: 'LIVE',
          name: `PlenaryLive ${runId}`,
          content: '<p>Live plenary</p>',
          categoryId: cat.id,
          eventId: evt.id,
          publishedSince: new Date().toISOString(),
          mustBeSigned: false,
          appreciations: true,
        });
        expect(topic.closedAt).not.toBeNull();
        expect((await adminClient.post(`/api/v1/topics/${topic.id}/open`)).status).toBe(200);

        const projCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
        const projPage = await projCtx.newPage();
        const projGuard = attachZeroThirdPartyGuard(projPage);

        const nlCtx = await browser.newContext({
          viewport: { width: 390, height: 844 },
          hasTouch: true,
          isMobile: true,
        });
        const nlPage = await nlCtx.newPage();
        const nlGuard = attachZeroThirdPartyGuard(nlPage);

        const targetClient = await clientAs('delegateIT');
        const nlClient = await clientAs('delegateNL');

        try {
          await loginViaCasUI(projPage, PERSONAS.admin.id);
          await projPage.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/live/projector`);
          await assertWcagAA(projPage, 'S07 Live Wall Projector 1920x1080');

          await loginViaCasUI(nlPage, PERSONAS.delegateNL.id);
          await nlPage.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/live`);
          await assertWcagAA(nlPage, 'S07 Live Wall Mobile');
          expect(
            await nlPage.evaluate(
              () => document.documentElement.scrollWidth <= window.innerWidth + 1,
            ),
          ).toBe(true);

          const signedMsg = await nlClient.post<{ id: string }>(
            `/api/v1/topics/${topic.id}/messages`,
            {
              type: 'QUESTION',
              summary: `Signed Q ${runId}`,
              text: 'Plenary question',
              anonymous: false,
            },
          );
          expect(signedMsg.status).toBe(201);
          const anonMsg = await targetClient.post<{ id: string }>(
            `/api/v1/topics/${topic.id}/messages`,
            {
              type: 'QUESTION',
              summary: `Abusive Anon ${runId}`,
              text: 'Disruptive content',
              anonymous: true,
            },
          );
          expect(anonMsg.status).toBe(201);

          await expect(projPage.getByText(`Signed Q ${runId}`)).toBeVisible({ timeout: 2_000 });
          await expect(projPage.getByText(`Abusive Anon ${runId}`)).toBeVisible({ timeout: 2_000 });
          expect(await projPage.content()).not.toContain(PERSONAS.delegateIT.id);

          expect(
            (
              await adminClient.post(
                `/api/v1/topics/${topic.id}/messages/${signedMsg.body.id}/mark-complete`,
              )
            ).status,
          ).toBe(200);
          expect(
            (
              await adminClient.post(
                `/api/v1/topics/${topic.id}/messages/${signedMsg.body.id}/undo-complete`,
              )
            ).status,
          ).toBe(200);

          expect(
            (
              await adminClient.post(
                `/api/v1/topics/${topic.id}/messages/${anonMsg.body.id}/delete-and-ban`,
              )
            ).status,
          ).toBe(200);
          await expect(projPage.getByText(`Abusive Anon ${runId}`)).toHaveCount(0, {
            timeout: 2_000,
          });

          const blocked = await targetClient.post(`/api/v1/topics/${topic.id}/messages`, {
            type: 'QUESTION',
            summary: 'After ban',
            text: 'Should fail',
            anonymous: false,
          });
          expect(blocked.status).toBe(403);

          projGuard.assertNoThirdPartyRequests();
          nlGuard.assertNoThirdPartyRequests();
        } finally {
          projGuard.detach();
          nlGuard.detach();
          await projCtx.close();
          await nlCtx.close();
          await adminClient.delete(`/api/v1/topics/${topic.id}`);
          await adminClient.delete(`/api/v1/categories/${cat.id}`);
          await adminClient.delete(`/api/v1/events/${evt.id}`);
        }
      });
    });
  });
