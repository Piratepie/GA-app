import type { AuthUserDto } from '../fixtures/index.js';
import {
  assertCanonicalError,
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createCategory,
  createEvent,
  createPngBuffer,
  createTopic,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  PERSONAS,
  patchConfig,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 4 — S16: Plenary Moderation, Live Permission Revocation & Ban Boundary', () => {
    test('S16: Live role grant/revoke without re-login + atomic delete-and-ban preserves read & statutory voting seat @m3 @security @invariant @ui @a11y @zero-3p', async ({
      adminClient,
      browser,
      clientAs,
    }) => {
      const runId = uniqueRunId('s16');

      await withConfigBackup(adminClient, async (orig) => {
        const targetClient = await clientAs('delegateIT', 'cas');
        const observerClient = await clientAs('delegateNL');

        // Step 1: Verify initial permissions via CAS session
        const meInitial = await targetClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(meInitial.status).toBe(200);
        expect(meInitial.body.isDashboardManager).toBe(false);
        expect(meInitial.body.isBanned).toBe(false);

        // Step 2: Live grant of Dashboard Manager role without re-login
        const grantRes = await patchConfig(adminClient, {
          dashboardManagers: [...orig.dashboardManagers, PERSONAS.delegateIT.id],
        });
        expect(grantRes.status).toBe(200);

        const meGranted = await targetClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(meGranted.status).toBe(200);
        expect(meGranted.body.isDashboardManager).toBe(true);

        // Step 3: Live revocation of Dashboard Manager role without re-login
        const revokeRes = await patchConfig(adminClient, {
          dashboardManagers: [...orig.dashboardManagers],
        });
        expect(revokeRes.status).toBe(200);

        const meRevoked = await targetClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(meRevoked.status).toBe(200);
        expect(meRevoked.body.isDashboardManager).toBe(false);

        const deniedImg = await targetClient.uploadMultipart('/api/v1/media/images', {
          file: { name: 'denied.png', mimeType: 'image/png', buffer: createPngBuffer(32, 32) },
        });
        expect(deniedImg.status).toBe(403);
        assertCanonicalError(deniedImg);

        // Step 4: Set up LIVE topic & active FORM_SECRET voting session
        const cat = await createCategory(adminClient, `S16Cat ${runId}`);
        const evt = await createEvent(adminClient, `S16Evt ${runId}`);
        let topicId: string | undefined;
        let sessionId: string | undefined;

        const obsCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const obsPage = await obsCtx.newPage();
        const obsGuard = attachZeroThirdPartyGuard(obsPage);

        const targetCtx = await browser.newContext({
          viewport: { width: 390, height: 844 },
          hasTouch: true,
          isMobile: true,
        });
        const targetPage = await targetCtx.newPage();
        const targetGuard = attachZeroThirdPartyGuard(targetPage);

        try {
          const topic = await createTopic(adminClient, {
            type: 'LIVE',
            name: `PlenaryMod ${runId}`,
            content: '<p>Live moderation session</p>',
            categoryId: cat.id,
            eventId: evt.id,
            publishedSince: new Date().toISOString(),
            mustBeSigned: false,
            appreciations: true,
          });
          topicId = topic.id;
          expect((await adminClient.post(`/api/v1/topics/${topic.id}/open`)).status).toBe(200);

          const session = await createVotingSession(adminClient, {
            name: `StatutorySeat ${runId}`,
            description: 'Banned delegate retains statutory seat',
            type: 'FORM_SECRET',
            isWeighted: false,
            eventId: evt.id,
            publishedSince: new Date().toISOString(),
          });
          sessionId = session.id;
          expect(
            (
              await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
                ballots: [
                  {
                    text: `Statutory Resolution ${runId}`,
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
                    voterIdentifier: `IT-STAT-${runId}`,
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

          // Target posts anonymous live message + observer posts a normal message
          const seedMsg = await observerClient.post<{ id: string }>(
            `/api/v1/topics/${topic.id}/messages`,
            {
              type: 'QUESTION',
              summary: `Constructive Q ${runId}`,
              text: 'Valid question',
              anonymous: false,
            },
          );
          expect(seedMsg.status).toBe(201);

          const anonMsg = await targetClient.post<{ id: string }>(
            `/api/v1/topics/${topic.id}/messages`,
            {
              type: 'QUESTION',
              summary: `Disruptive Anon ${runId}`,
              text: 'Rule violation',
              anonymous: true,
            },
          );
          expect(anonMsg.status).toBe(201);

          await loginAs(obsPage, PERSONAS.delegateNL.id);
          await obsPage.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/live`);
          await expect(obsPage.getByText(`Disruptive Anon ${runId}`)).toBeVisible();
          const obsHtml = await obsPage.content();
          expect(obsHtml).not.toContain('authorUserId');
          expect(obsHtml).not.toContain(PERSONAS.delegateIT.id);
          await assertWcagAA(obsPage, 'S16 Observer Live Wall Desktop');

          // Atomic delete-and-ban on the anonymous message
          const banRes = await adminClient.post(
            `/api/v1/topics/${topic.id}/messages/${anonMsg.body.id}/delete-and-ban`,
          );
          expect(banRes.status).toBe(200);
          await expect(obsPage.getByText(`Disruptive Anon ${runId}`)).toHaveCount(0, {
            timeout: 2_000,
          });

          // Immediately banned without re-login
          const meBanned = await targetClient.get<AuthUserDto>('/api/v1/auth/me');
          expect(meBanned.status).toBe(200);
          expect(meBanned.body.isBanned).toBe(true);

          // Blocked from posting signed/anonymous messages and upvoting
          expect(
            (
              await targetClient.post(`/api/v1/topics/${topic.id}/messages`, {
                type: 'QUESTION',
                summary: 'Signed while banned',
                text: 'Blocked',
                anonymous: false,
              })
            ).status,
          ).toBe(403);
          expect(
            (
              await targetClient.post(`/api/v1/topics/${topic.id}/messages`, {
                type: 'QUESTION',
                summary: 'Anon while banned',
                text: 'Blocked',
                anonymous: true,
              })
            ).status,
          ).toBe(403);
          expect(
            (
              await targetClient.post(
                `/api/v1/topics/${topic.id}/messages/${seedMsg.body.id}/upvotes`,
              )
            ).status,
          ).toBe(403);

          // Retains read access to Live Wall
          const readWhileBanned = await targetClient.get(`/api/v1/topics/${topic.id}/messages`);
          expect(readWhileBanned.status).toBe(200);

          // Retains statutory voting seat access on mobile 390x844
          await loginAs(targetPage, PERSONAS.delegateIT.id);
          await targetPage.goto(`${e2eEnv.baseUrl}/voting/${session.id}`);
          await expect(
            targetPage.getByRole('group', { name: `Statutory Resolution ${runId}` }),
          ).toBeVisible();
          await assertWcagAA(targetPage, 'S16 Banned Delegate Statutory Voting Mobile');
          expect(
            await targetPage.evaluate(
              () => document.documentElement.scrollWidth <= window.innerWidth + 1,
            ),
          ).toBe(true);

          await targetPage.getByRole('radio', { name: 'Approve' }).click();
          await targetPage.getByRole('button', { name: /submit/i }).click();
          await targetPage
            .getByRole('dialog')
            .getByRole('button', { name: /confirm|submit/i })
            .click();
          await expect(targetPage.getByText(/your vote was recorded/i)).toBeVisible();

          obsGuard.assertNoThirdPartyRequests();
          targetGuard.assertNoThirdPartyRequests();
        } finally {
          obsGuard.detach();
          targetGuard.detach();
          await obsCtx.close();
          await targetCtx.close();
          if (sessionId) await deleteVotingSession(adminClient, sessionId);
          if (topicId) await adminClient.delete(`/api/v1/topics/${topicId}`);
          await adminClient.delete(`/api/v1/categories/${cat.id}`);
          await adminClient.delete(`/api/v1/events/${evt.id}`);
        }
      });
    });
  });
