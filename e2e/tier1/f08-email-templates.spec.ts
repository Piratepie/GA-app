import {
  ALL_EMAIL_TEMPLATE_KEYS,
  expect,
  PERSONAS,
  test,
  uniqueRunId,
  withTemplateBackup,
} from '../fixtures/index.js';

interface EmailTemplateDto {
  id: string | null;
  key: string;
  locale: string;
  title: string;
  description: string;
  subject: string;
  bodyMjml: string;
  availableVariables: string[];
}

test.describe
  .serial('Tier 1 — F08: Editable MJML Email Templates', () => {
    test('T1-F08-01: Admin lists all 10 seeded default MJML email templates for locale en @m1', async ({
      adminClient,
    }) => {
      const res = await adminClient.get<{ templates: EmailTemplateDto[] }>(
        '/api/v1/configurations/email-templates?locale=en',
      );
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.templates)).toBe(true);
      expect(res.body.templates).toHaveLength(12);

      const keys = res.body.templates.map((t) => t.key);
      for (const expectedKey of ALL_EMAIL_TEMPLATE_KEYS) {
        expect(keys).toContain(expectedKey);
        const tpl = res.body.templates.find((t) => t.key === expectedKey);
        expect(tpl?.subject.length).toBeGreaterThan(0);
        expect(tpl?.bodyMjml).toContain('<mjml');
      }
    });

    test('T1-F08-02: Admin updates a template subject and bodyMjml and persists changes @m1', async ({
      adminClient,
    }) => {
      const runId = uniqueRunId('tpl');
      const customSubject = `Custom Subject ${runId}: {{title}}`;
      const customMjml = `<mjml><mj-body><mj-section><mj-column><mj-text>Hello {{user}}, open {{url}} (${runId})</mj-text></mj-column></mj-section></mj-body></mjml>`;

      await withTemplateBackup(adminClient, 'notify-voting-open', 'en', async () => {
        const putRes = await adminClient.put<EmailTemplateDto>(
          '/api/v1/configurations/email-templates/notify-voting-open/en',
          {
            subject: customSubject,
            bodyMjml: customMjml,
          },
        );
        expect(putRes.status).toBe(200);
        expect(putRes.body.subject).toBe(customSubject);
        expect(putRes.body.bodyMjml).toBe(customMjml);

        const getRes = await adminClient.get<EmailTemplateDto>(
          '/api/v1/configurations/email-templates/notify-voting-open/en',
        );
        expect(getRes.status).toBe(200);
        expect(getRes.body.subject).toBe(customSubject);
        expect(getRes.body.bodyMjml).toBe(customMjml);
      });
    });

    test('T1-F08-03: Admin resets an edited template back to built-in default MJML @m1', async ({
      adminClient,
    }) => {
      const runId = uniqueRunId('reset');
      await withTemplateBackup(adminClient, 'notify-new-question', 'en', async () => {
        const editRes = await adminClient.put<EmailTemplateDto>(
          '/api/v1/configurations/email-templates/notify-new-question/en',
          {
            subject: `Edited ${runId} {{title}}`,
            bodyMjml: `<mjml><mj-body><mj-section><mj-column><mj-text>Temp ${runId}</mj-text></mj-column></mj-section></mj-body></mjml>`,
          },
        );
        expect(editRes.status).toBe(200);

        const resetRes = await adminClient.post<EmailTemplateDto>(
          '/api/v1/configurations/email-templates/notify-new-question/en/reset',
        );
        expect(resetRes.status).toBe(200);
        expect(resetRes.body.subject).not.toContain(runId);
        expect(resetRes.body.bodyMjml).not.toContain(runId);
        expect(resetRes.body.bodyMjml).toContain('<mjml');

        const getRes = await adminClient.get<EmailTemplateDto>(
          '/api/v1/configurations/email-templates/notify-new-question/en',
        );
        expect(getRes.status).toBe(200);
        expect(getRes.body.subject).toBe(resetRes.body.subject);
      });
    });

    test('T1-F08-04: Admin sends test email for a template and Mailpit receives compiled HTML @m1 @mailpit', async ({
      adminClient,
      mailpit,
    }) => {
      const since = new Date();
      const sendRes = await adminClient.post<{ sentTo: string; messageId: string }>(
        '/api/v1/configurations/email-templates/notify-voting-open/en/test',
        {},
      );
      expect(sendRes.status).toBe(200);
      expect(sendRes.body.sentTo.toLowerCase()).toBe(PERSONAS.admin.email.toLowerCase());
      expect(sendRes.body.messageId.length).toBeGreaterThan(0);

      const email = await mailpit.waitForEmail({
        to: PERSONAS.admin.email,
        receivedAfter: since,
        timeoutMs: 10_000,
      });
      expect(email.HTML).toContain('<html');
      expect(email.HTML).not.toContain('<mjml');
      expect(email.HTML).not.toContain('{{title}}');
      expect(email.HTML).not.toContain('{{user}}');
    });

    test('T1-F08-05: Admin fetches JSON preview and downloadable compiled .html preview @m1', async ({
      adminClient,
    }) => {
      const jsonPreview = await adminClient.get<{ subject: string; html: string }>(
        '/api/v1/configurations/email-templates/notify-new-question/en/preview',
      );
      expect(jsonPreview.status).toBe(200);
      expect(jsonPreview.body.subject.length).toBeGreaterThan(0);
      expect(jsonPreview.body.html.toLowerCase()).toContain('<!doctype html>');
      expect(jsonPreview.body.html).not.toContain('<mjml');

      const downloadPreview = await adminClient.get<string>(
        '/api/v1/configurations/email-templates/notify-new-question/en/preview?download=true',
      );
      expect(downloadPreview.status).toBe(200);
      expect(downloadPreview.headers['content-type'] ?? '').toContain('text/html');
      expect(downloadPreview.headers['content-disposition'] ?? '').toContain(
        'notify-new-question-en.html',
      );
      expect(downloadPreview.rawText.toLowerCase()).toContain('<!doctype html>');
    });
  });
