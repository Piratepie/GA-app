import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createCategory,
  createEvent,
  createOpportunity,
  createTopic,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
  withTemplateBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 4 — S15: Email Templates Customization & Live Workflow Delivery', () => {
    test('S15: Admin customizes MJML templates, triggers Q&A and Application workflows, verifies customized Mailpit HTML, and resets @m4 @mailpit @ui @a11y @zero-3p', async ({
      adminClient,
      browser,
      clientAs,
      mailpit,
    }) => {
      const runId = uniqueRunId('s15');
      const nlClient = await clientAs('delegateNL');
      const itClient = await clientAs('delegateIT');
      const oppClient = await clientAs('oppMgr');

      await withTemplateBackup(adminClient, 'notify-new-question', 'en', async () => {
        await withTemplateBackup(adminClient, 'notify-application-approved', 'en', async () => {
          const cat = await createCategory(adminClient, `S15Cat ${runId}`);
          const evt = await createEvent(adminClient, `S15Evt ${runId}`);
          let topicId: string | undefined;
          let oppId: string | undefined;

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
            // Admin verifies Email Templates UI & WCAG 2.1 AA
            await loginViaCasUI(adminPage, PERSONAS.admin.id);
            await adminPage.goto(`${e2eEnv.baseUrl}/configurations?tab=emails`);
            await expect(
              adminPage.getByRole('heading', { level: 1, name: 'E-mail Texts' }),
            ).toBeVisible();
            await assertWcagAA(adminPage, 'S15 Admin Email Templates');

            // Customize MJML templates with unique runId markers
            const qMarker = `CUSTOM_QA_TPL_${runId}`;
            const appMarker = `CUSTOM_APP_TPL_${runId}`;

            const updateQ = await adminClient.put(
              '/api/v1/configurations/email-templates/notify-new-question/en',
              {
                subject: `[${qMarker}] New question on {{title}}`,
                bodyMjml: `<mjml><mj-body><mj-section><mj-column><mj-text>${qMarker}: {{summary}}</mj-text></mj-column></mj-section></mj-body></mjml>`,
              },
            );
            expect(updateQ.status).toBe(200);

            const updateApp = await adminClient.put(
              '/api/v1/configurations/email-templates/notify-application-approved/en',
              {
                subject: `[${appMarker}] Application approved for {{title}}`,
                bodyMjml: `<mjml><mj-body><mj-section><mj-column><mj-text>${appMarker}: {{reviewMessage}}</mj-text></mj-column></mj-section></mj-body></mjml>`,
              },
            );
            expect(updateApp.status).toBe(200);

            // Seed Standard Q&A topic & Opportunity
            const topic = await createTopic(adminClient, {
              type: 'STANDARD',
              name: `TemplateQA ${runId}`,
              content: '<p>Custom email test topic</p>',
              categoryId: cat.id,
              eventId: evt.id,
              publishedSince: new Date().toISOString(),
              subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
            });
            topicId = topic.id;

            const opp = await createOpportunity(oppClient, {
              name: `TemplateOpp ${runId}`,
              content: '<p>Custom email opportunity</p>',
              contactEmail: 'elections@esn.test',
              publishedSince: new Date().toISOString(),
            });
            oppId = opp.id;

            // Trigger notify-new-question
            const qSentAt = new Date();
            const qRes = await nlClient.post<{ id: string }>(
              `/api/v1/topics/${topic.id}/questions`,
              {
                summary: `CustomTplQ ${runId}`,
                text: 'Testing custom MJML template delivery',
              },
            );
            expect(qRes.status).toBe(201);

            const qEmail = await mailpit.waitForEmail({
              to: PERSONAS.delegateIT.email,
              subjectContains: qMarker,
              bodyContains: qMarker,
              receivedAfter: qSentAt,
            });
            expect(qEmail.HTML).toContain('<html');
            expect(qEmail.HTML).not.toContain('<mjml');

            // Trigger notify-application-approved
            const appRes = await itClient.post<{ id: string }>(
              `/api/v1/opportunities/${opp.id}/applications`,
              { motivation: `Candidate motivation ${runId}` },
            );
            expect(appRes.status).toBe(201);

            const appSentAt = new Date();
            const approveRes = await oppClient.post(
              `/api/v1/opportunities/${opp.id}/applications/${appRes.body.id}/approve`,
              { reviewMessage: `Approved ${runId}` },
            );
            expect(approveRes.status).toBe(200);

            const appEmail = await mailpit.waitForEmail({
              to: PERSONAS.delegateIT.email,
              subjectContains: appMarker,
              bodyContains: appMarker,
              receivedAfter: appSentAt,
            });
            expect(appEmail.HTML).toContain('<html');
            expect(appEmail.HTML).not.toContain('<mjml');

            // Delegate verifies both surfaces on Mobile 390x844
            await loginViaCasUI(delPage, PERSONAS.delegateIT.id);
            await delPage.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/standard`);
            await expect(delPage.getByText(`CustomTplQ ${runId}`)).toBeVisible();
            await assertWcagAA(delPage, 'S15 Standard Topic Mobile');

            await delPage.goto(`${e2eEnv.baseUrl}/opportunities/${opp.id}`);
            await expect(delPage.getByText(`TemplateOpp ${runId}`)).toBeVisible();
            await assertWcagAA(delPage, 'S15 Opportunity Mobile');

            // Reset both templates and verify markers cleared
            const resetQ = await adminClient.post<{ subject: string; bodyMjml: string }>(
              '/api/v1/configurations/email-templates/notify-new-question/en/reset',
            );
            expect(resetQ.status).toBe(200);
            expect(resetQ.body.subject).not.toContain(qMarker);
            expect(resetQ.body.bodyMjml).not.toContain(qMarker);

            const resetApp = await adminClient.post<{ subject: string; bodyMjml: string }>(
              '/api/v1/configurations/email-templates/notify-application-approved/en/reset',
            );
            expect(resetApp.status).toBe(200);
            expect(resetApp.body.subject).not.toContain(appMarker);
            expect(resetApp.body.bodyMjml).not.toContain(appMarker);

            adminGuard.assertNoThirdPartyRequests();
            delGuard.assertNoThirdPartyRequests();
          } finally {
            adminGuard.detach();
            delGuard.detach();
            await adminCtx.close();
            await delCtx.close();
            if (topicId) await adminClient.delete(`/api/v1/topics/${topicId}`);
            if (oppId) await oppClient.delete(`/api/v1/opportunities/${oppId}`);
            await adminClient.delete(`/api/v1/categories/${cat.id}`);
            await adminClient.delete(`/api/v1/events/${evt.id}`);
          }
        });
      });
    });
  });
