import {
  ALL_EMAIL_TEMPLATE_KEYS,
  assertWcagAA,
  e2eEnv,
  expect,
  loginAs,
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
    test('T1-F08-01: Admin lists all seeded default MJML email templates for locale en @m1', async ({
      adminClient,
    }) => {
      const res = await adminClient.get<{ templates: EmailTemplateDto[] }>(
        '/api/v1/configurations/email-templates?locale=en',
      );
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.templates)).toBe(true);
      expect(res.body.templates).toHaveLength(13);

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

    test('T1-F08-06: Preview, edit and test a saved email from the register on a phone @m1 @ui @mailpit', async ({
      adminClient,
      browser,
      mailpit,
    }) => {
      const key = 'notify-new-question';
      const endpoint = `/api/v1/configurations/email-templates/${key}/en`;
      const example = uniqueRunId('email_ui');
      const address = `${example}@example.test`;
      await withTemplateBackup(adminClient, key, 'en', async () => {
        const original = await adminClient.get<EmailTemplateDto>(endpoint);
        const title = original.body.title;
        const seed = await adminClient.put<EmailTemplateDto>(endpoint, {
          subject: 'Original {{title}}',
          bodyMjml:
            '<mjml><mj-body><mj-section background-color="#f2fbfe"><mj-column><mj-text>Hello {{user}}</mj-text><mj-button href="{{url}}">Open topic</mj-button></mj-column></mj-section></mj-body></mjml>',
        });
        expect(seed.status).toBe(200);
        const context = await browser.newContext({
          viewport: { width: 320, height: 568 },
          isMobile: true,
          hasTouch: true,
        });
        try {
          const page = await context.newPage();
          await loginAs(page, PERSONAS.admin.id);
          await page.goto(`${e2eEnv.baseUrl}/configurations?tab=emails`);
          const view = page.getByRole('button', { name: `View: ${title}`, exact: true });
          const dialog = page.getByRole('dialog');
          const email = page.frameLocator('iframe[title="Email preview"]').locator('body');
          await expect(view).toBeInViewport({ ratio: 1 });
          await assertWcagAA(page, 'Email templates register');
          await view.click();
          await expect(email).toContainText('Ada');
          await expect(dialog.getByLabel('Subject line')).toHaveCount(0);
          await page.keyboard.press('Escape');
          await expect(view).toBeFocused();

          await page.getByRole('button', { name: `Edit: ${title}`, exact: true }).click();
          await dialog.getByLabel('Subject line').fill(`${example}: {{title}}`);
          await dialog
            .getByRole('textbox', { name: 'Section text' })
            .fill(`${example}: Hello {{user}}`);
          await dialog.getByLabel('Email section').click();
          await page.getByRole('option', { name: /Button: Open topic/ }).click();
          await dialog.getByLabel('Button label').fill('Read the topic');
          await dialog.getByRole('button', { name: 'Save template' }).click();
          await expect(dialog).toHaveCount(0);
          const edited = await adminClient.get<EmailTemplateDto>(endpoint);
          expect(edited.body.bodyMjml).toContain('background-color="#f2fbfe"');
          expect(edited.body.bodyMjml).toContain('href="{{url}}">Read the topic</mj-button>');
          await view.click();
          await expect(email).toContainText(`${example}: Hello Ada`);
          await expect(email).toContainText('Read the topic');
          await expect(email).not.toContainText('{{user}}');
          await dialog.getByRole('button', { name: 'Close dialog' }).click();
          await expect(dialog).toHaveCount(0);

          const since = new Date();
          await page.getByRole('button', { name: `Send test: ${title}`, exact: true }).click();
          const recipient = dialog.getByLabel('Recipient email address');
          await expect(recipient).toHaveValue(PERSONAS.admin.email);
          const send = dialog.getByRole('button', { name: 'Send test email', exact: true });
          await recipient.fill('invalid');
          await send.click();
          await expect(dialog).toBeVisible();
          await expect(recipient).toBeFocused();
          await recipient.fill(address);
          await send.click();
          await expect(page.getByText(`Test email sent to ${address}.`)).toBeVisible();
          const received = await mailpit.waitForEmail({ to: address, receivedAfter: since });
          expect(received.Subject).toContain(example);
          expect(received.HTML).toContain(example);
          expect(received.HTML).not.toContain('{{user}}');
        } finally {
          await context.close();
        }
      });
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
