import {
  createCategory,
  createEvent,
  createTopic,
  createVotingSession,
  deleteVotingSession,
  expect,
  futureIso,
  PERSONAS,
  test,
  uniqueRunId,
  withTemplateBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 3 — T3-13: Editable MJML Templates × Real Workflow Emails × Reset', () => {
    test('T3-13: Custom MJML edits appear in real Q&A and voting-open workflow emails, then reset restores defaults @m4 @mailpit', async ({
      adminClient,
      clientAs,
      mailpit,
    }) => {
      const runId = uniqueRunId('t313');
      const nlClient = await clientAs('delegateNL');

      await withTemplateBackup(adminClient, 'notify-new-question', 'en', async () => {
        await withTemplateBackup(adminClient, 'notify-voting-open', 'en', async () => {
          expect(
            (
              await adminClient.put(
                '/api/v1/configurations/email-templates/notify-new-question/en',
                {
                  subject: `[CUSTOM-${runId}] {{title}}`,
                  bodyMjml: `<mjml><mj-body><mj-section><mj-column><mj-text>CUSTOM_MARKER_${runId} {{detail}}</mj-text></mj-column></mj-section></mj-body></mjml>`,
                },
              )
            ).status,
          ).toBe(200);

          expect(
            (
              await adminClient.put(
                '/api/v1/configurations/email-templates/notify-voting-open/en',
                {
                  subject: `[VOTE-${runId}] {{title}}`,
                  bodyMjml: `<mjml><mj-body><mj-section><mj-column><mj-text>VOTE_MARKER_${runId} {{url}}</mj-text></mj-column></mj-section></mj-body></mjml>`,
                },
              )
            ).status,
          ).toBe(200);

          const cat = await createCategory(adminClient);
          const evt = await createEvent(adminClient);
          const topic = await createTopic(adminClient, {
            type: 'STANDARD',
            name: `TplTopic ${runId}`,
            content: '<p>Body</p>',
            categoryId: cat.id,
            eventId: evt.id,
            publishedSince: new Date().toISOString(),
            subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
          });
          const session = await createVotingSession(adminClient, {
            name: `TplVote ${runId}`,
            type: 'FORM_SECRET',
            isWeighted: false,
            publishedSince: new Date().toISOString(),
          });

          try {
            const t1 = new Date();
            await nlClient.post(`/api/v1/topics/${topic.id}/posts`, {
              kind: 'QUESTION',
              summary: `Q1 ${runId}`,
              text: 'Body',
            });
            const qMail = await mailpit.waitForEmail({
              to: PERSONAS.delegateIT.email,
              subjectContains: `[CUSTOM-${runId}]`,
              receivedAfter: t1,
            });
            expect(qMail.HTML).toContain(`CUSTOM_MARKER_${runId}`);

            await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
              ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
            });
            await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
              voters: [
                {
                  voterIdentifier: `NL-${runId}`,
                  label: `NL ${runId}`,
                  weight: 1,
                  holderUserId: PERSONAS.delegateNL.id,
                },
              ],
            });
            const t2 = new Date();
            await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
              endsAt: futureIso(20),
              timezone: 'Europe/Brussels',
              sendOpenEmail: true,
            });
            const vMail = await mailpit.waitForEmail({
              to: PERSONAS.delegateNL.email,
              subjectContains: `[VOTE-${runId}]`,
              receivedAfter: t2,
            });
            expect(vMail.HTML).toContain(`VOTE_MARKER_${runId}`);
            expect(vMail.HTML).not.toContain('?code=');
            expect(vMail.HTML).not.toContain('?token=');

            // Reset and verify custom marker is gone on subsequent email
            await adminClient.post(
              '/api/v1/configurations/email-templates/notify-new-question/en/reset',
            );
            const t3 = new Date();
            await nlClient.post(`/api/v1/topics/${topic.id}/posts`, {
              kind: 'QUESTION',
              summary: `Q2 ${runId}`,
              text: 'After reset',
            });
            const resetMail = await mailpit.waitForEmail({
              to: PERSONAS.delegateIT.email,
              bodyContains: `Q2 ${runId}`,
              receivedAfter: t3,
            });
            expect(resetMail.HTML).not.toContain(`CUSTOM_MARKER_${runId}`);
          } finally {
            await deleteVotingSession(adminClient, session.id);
            await adminClient.delete(`/api/v1/topics/${topic.id}`);
            await adminClient.delete(`/api/v1/categories/${cat.id}`);
            await adminClient.delete(`/api/v1/events/${evt.id}`);
          }
        });
      });
    });
  });
