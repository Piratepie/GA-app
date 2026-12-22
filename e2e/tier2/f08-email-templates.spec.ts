import {
  assertCanonicalError,
  expect,
  PERSONAS,
  test,
  withTemplateBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 2 — F08: Editable MJML Email Templates Negative & Security', () => {
    test('T2-F08-01: Unauthenticated and non-admin roles cannot list, edit, reset, preview, or test-send email templates @m1 @security @invariant', async ({
      anonClient,
      clientAs,
    }) => {
      const basePath = '/api/v1/configurations/email-templates/notify-new-question/en';

      expect((await anonClient.get('/api/v1/configurations/email-templates')).status).toBe(401);
      expect((await anonClient.get(basePath)).status).toBe(401);
      expect((await anonClient.put(basePath, { subject: 'x', bodyMjml: '<mjml/>' })).status).toBe(
        401,
      );
      expect((await anonClient.post(`${basePath}/reset`)).status).toBe(401);
      expect((await anonClient.get(`${basePath}/preview`)).status).toBe(401);
      expect((await anonClient.post(`${basePath}/test`, {})).status).toBe(401);

      for (const role of ['delegateNL', 'dashboardMgr', 'oppMgr'] as const) {
        const client = await clientAs(role);
        expect((await client.get('/api/v1/configurations/email-templates')).status).toBe(403);
        expect((await client.get(basePath)).status).toBe(403);
        expect((await client.put(basePath, { subject: 'x', bodyMjml: '<mjml/>' })).status).toBe(
          403,
        );
        expect((await client.post(`${basePath}/reset`)).status).toBe(403);
        expect((await client.get(`${basePath}/preview`)).status).toBe(403);
        expect((await client.post(`${basePath}/test`, {})).status).toBe(403);
      }
    });

    test('T2-F08-02: Invalid MJML syntax is rejected with 400 INVALID_EMAIL_TEMPLATE and preserves previous template @m1', async ({
      adminClient,
    }) => {
      const path = '/api/v1/configurations/email-templates/notify-new-question/en';
      const before = await adminClient.get<{ subject: string; bodyMjml: string }>(path);
      expect(before.status).toBe(200);

      const invalid = await adminClient.put(path, {
        subject: 'Valid subject',
        bodyMjml:
          '<mjml><mj-body><mj-unknown-broken-tag>oops</mj-unknown-broken-tag></mj-body></mjml>',
      });
      expect(invalid.status).toBe(400);
      const err = assertCanonicalError(invalid);
      expect(err.error.code).toBe('INVALID_EMAIL_TEMPLATE');

      const after = await adminClient.get<{ subject: string; bodyMjml: string }>(path);
      expect(after.status).toBe(200);
      expect(after.body.subject).toBe(before.body.subject);
      expect(after.body.bodyMjml).toBe(before.body.bodyMjml);
    });

    test('T2-F08-03: Empty subject/bodyMjml and unclosed Handlebars block are rejected with 400 @m1', async ({
      adminClient,
    }) => {
      const path = '/api/v1/configurations/email-templates/notify-new-question/en';
      const validMjml =
        '<mjml><mj-body><mj-section><mj-column><mj-text>Hi {{user}}</mj-text></mj-column></mj-section></mj-body></mjml>';

      const emptySubject = await adminClient.put(path, { subject: '', bodyMjml: validMjml });
      expect(emptySubject.status).toBe(400);
      assertCanonicalError(emptySubject);

      const emptyBody = await adminClient.put(path, { subject: 'Hello', bodyMjml: '' });
      expect(emptyBody.status).toBe(400);
      assertCanonicalError(emptyBody);

      const badHandlebars = await adminClient.put(path, {
        subject: 'Hello',
        bodyMjml:
          '<mjml><mj-body><mj-section><mj-column><mj-text>{{#if user}}unclosed</mj-text></mj-column></mj-section></mj-body></mjml>',
      });
      expect(badHandlebars.status).toBe(400);
      assertCanonicalError(badHandlebars);
    });

    test('T2-F08-04: Unknown template key returns 400 INVALID_TEMPLATE_KEY across all template endpoints @m1', async ({
      adminClient,
    }) => {
      const badPath = '/api/v1/configurations/email-templates/notify-nonexistent-key/en';
      const getRes = await adminClient.get(badPath);
      expect(getRes.status).toBe(400);
      expect(assertCanonicalError(getRes).error.code).toBe('INVALID_TEMPLATE_KEY');

      const putRes = await adminClient.put(badPath, {
        subject: 'X',
        bodyMjml:
          '<mjml><mj-body><mj-section><mj-column><mj-text>X</mj-text></mj-column></mj-section></mj-body></mjml>',
      });
      expect(putRes.status).toBe(400);
      expect(assertCanonicalError(putRes).error.code).toBe('INVALID_TEMPLATE_KEY');

      const resetRes = await adminClient.post(`${badPath}/reset`);
      expect(resetRes.status).toBe(400);
      expect(assertCanonicalError(resetRes).error.code).toBe('INVALID_TEMPLATE_KEY');

      const testRes = await adminClient.post(`${badPath}/test`, {});
      expect(testRes.status).toBe(400);
      expect(assertCanonicalError(testRes).error.code).toBe('INVALID_TEMPLATE_KEY');
    });

    test('T2-F08-05: Handlebars prototype-access SSTI payload never executes code or leaks secrets @m1 @security @mailpit', async ({
      adminClient,
      mailpit,
    }) => {
      const path = '/api/v1/configurations/email-templates/notify-new-question/en';
      const sstiMjml =
        '<mjml><mj-body><mj-section><mj-column><mj-text>Probe: {{constructor.constructor("return process.env")()}}</mj-text></mj-column></mj-section></mj-body></mjml>';

      await withTemplateBackup(adminClient, 'notify-new-question', 'en', async () => {
        const saveRes = await adminClient.put(path, {
          subject: 'SSTI Check {{title}}',
          bodyMjml: sstiMjml,
        });

        if (saveRes.status === 400) {
          assertCanonicalError(saveRes);
          return;
        }

        expect(saveRes.status).toBe(200);
        const preview = await adminClient.get<{ html: string }>(`${path}/preview`);
        expect(preview.status).toBe(200);
        expect(preview.body.html).not.toContain('SESSION_SECRET');
        expect(preview.body.html).not.toContain('DATABASE_URL');
        expect(preview.body.html).not.toContain('[object process]');

        const since = new Date();
        const sent = await adminClient.post(`${path}/test`, {});
        expect(sent.status).toBe(200);
        const mail = await mailpit.waitForEmail({
          to: PERSONAS.admin.email,
          receivedAfter: since,
          timeoutMs: 10_000,
        });
        expect(mail.HTML).not.toContain('SESSION_SECRET');
        expect(mail.HTML).not.toContain('DATABASE_URL');
        expect(mail.HTML).not.toContain('[object process]');
      });
    });
  });
