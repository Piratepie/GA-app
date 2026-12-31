import { EMAIL_TEMPLATE_KEYS } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { createLogger } from '../../src/core/logger.js';
import {
  DEFAULT_EMAIL_TEMPLATES,
  getSampleEmailVariables,
} from '../../src/core/mail/default-templates.js';
import { renderEmailTemplate } from '../../src/core/mail/renderer.js';
import { MailService } from '../../src/core/mail/service.js';
import { InMemoryMailTransport } from '../../src/core/mail/transport.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { makeTestEnv } from '../setup/test-app.js';

describe('mail renderer & all default MJML templates', () => {
  it('compiles all default MJML templates strictly with sample variables', async () => {
    const vars = getSampleEmailVariables('https://ga.example.org', 'Ada Admin');

    for (const key of EMAIL_TEMPLATE_KEYS) {
      const tpl = DEFAULT_EMAIL_TEMPLATES[key];
      const rendered = await renderEmailTemplate(tpl.subject, tpl.bodyMjml, vars, { strict: true });

      expect(rendered.subject.length).toBeGreaterThan(0);
      expect(rendered.html).toContain('<!doctype html>');
      expect(rendered.html).toContain('Ada Admin');
      expect(rendered.text.length).toBeGreaterThan(20);
      // Opening an email must not call another company, such as for a font.
      expect(rendered.html).not.toContain('fonts.googleapis.com');
    }
  });

  it('escapes HTML script tags in body variables and strips CR/LF from subjects', async () => {
    const rendered = await renderEmailTemplate(
      'Alert: {{title}}\r\nBcc: evil@attacker.tld',
      DEFAULT_EMAIL_TEMPLATES['notify-new-question'].bodyMjml,
      {
        user: '<script>alert(1)</script>',
        title: 'Safe Topic',
        detail: 'Detail',
        url: 'https://ga.example.org',
      },
      { strict: true },
    );

    expect(rendered.subject).not.toContain('\r');
    expect(rendered.subject).not.toContain('\n');
    expect(rendered.html).not.toContain('<script>alert(1)</script>');
    expect(rendered.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('keeps links usable in the plain-text version', async () => {
    const url = 'https://ga.example.org/vote/abc?code=x_1&lang=en';
    const { text } = await renderEmailTemplate(
      'Vote',
      '<mjml><mj-body><mj-section><mj-column><mj-text>Hi {{user}}</mj-text><mj-button href="{{url}}">Vote</mj-button></mj-column></mj-section></mj-body></mjml>',
      { user: "O'Neill & co", url },
      { strict: true },
    );
    expect(text).toContain("Hi O'Neill & co");
    expect(text).toContain(url);
  });

  it('puts the styles and attributes from the head of a custom template on the matching elements', async () => {
    const { html } = await renderEmailTemplate(
      'Vote',
      `<mjml>
        <mj-head>
          <mj-html-attributes>
            <mj-selector path=".note div"><mj-html-attribute name="data-id">42</mj-html-attribute></mj-selector>
          </mj-html-attributes>
          <mj-style inline="inline">.note a:first-child { color: #ec008c }</mj-style>
        </mj-head>
        <mj-body><mj-section><mj-column>
          <mj-text css-class="note"><a href="{{url}}">Hi {{user}}</a></mj-text>
        </mj-column></mj-section></mj-body>
      </mjml>`,
      { user: 'Zoë', url: 'https://ga.example.org' },
      { strict: true },
    );
    expect(html).toMatch(/<div[^>]* data-id="42"/);
    expect(html).toContain('<a href="https://ga.example.org" style="color: #ec008c;">Hi Zoë</a>');
  });

  it('rejects invalid MJML and invalid Handlebars syntax with 400 INVALID_EMAIL_TEMPLATE', async () => {
    await expect(
      renderEmailTemplate(
        'Test',
        '<mjml><mj-body><mj-not-a-real-tag>Bad</mj-not-a-real-tag></mj-body></mjml>',
        {},
        { strict: true },
      ),
    ).rejects.toMatchObject({ status: 400, code: 'INVALID_EMAIL_TEMPLATE' });

    await expect(
      renderEmailTemplate(
        'Test',
        '<mjml><mj-body>{{#if unclosed}}</mj-body></mjml>',
        {},
        { strict: true },
      ),
    ).rejects.toMatchObject({ status: 400, code: 'INVALID_EMAIL_TEMPLATE' });
  });

  it('strips NUL and Unicode line separators from subject and redacts process.cwd() from strict MJML errors', async () => {
    const rendered = await renderEmailTemplate(
      'Hello {{title}}',
      DEFAULT_EMAIL_TEMPLATES['notify-new-question'].bodyMjml,
      {
        user: 'Delegate',
        title: 'A\x00B\u2028C\u2029D\x7fE',
        detail: 'Detail',
        url: 'https://ga.example.org',
      },
      { strict: true },
    );

    expect(rendered.subject).toBe('Hello A B C D E');

    let caughtError: unknown;
    try {
      await renderEmailTemplate(
        'Test',
        '<mjml><mj-body><mj-nonexistent>Bad</mj-nonexistent></mj-body></mjml>',
        {},
        { strict: true },
      );
    } catch (err) {
      caughtError = err;
    }
    expect(caughtError).toBeInstanceOf(Error);
    expect((caughtError as Error).message).not.toContain(process.cwd());
  });

  it('strips backslashes and control characters from MailService RFC 5322 From display name', async () => {
    const transport = new InMemoryMailTransport();
    const fakePrisma = {
      emailTemplate: {
        findUnique: async () => null,
      },
      appConfiguration: {
        findUnique: async () => ({ appTitle: 'ESN "GA"\\\r\nAdmin' }),
      },
    } as unknown as PrismaClient;

    const service = new MailService(fakePrisma, transport, makeTestEnv(), createLogger('silent'));
    await service.sendTemplatedEmail({
      to: 'delegate@esn.org',
      templateKey: 'notify-new-question',
      locale: 'en',
      variables: getSampleEmailVariables('https://ga.example.org', 'Delegate'),
    });

    expect(transport.messages).toHaveLength(1);
    expect(transport.messages[0]?.from).toBe('"ESN GAAdmin" <no-reply@test.local>');
  });

  it('strips Unicode line and paragraph separators (\\u2028 and \\u2029) from MailService From display name', async () => {
    const transport = new InMemoryMailTransport();
    const fakePrisma = {
      emailTemplate: {
        findUnique: async () => null,
      },
      appConfiguration: {
        findUnique: async () => ({ appTitle: 'ESN\u2028Assembly\u2029GA' }),
      },
    } as unknown as PrismaClient;

    const service = new MailService(fakePrisma, transport, makeTestEnv(), createLogger('silent'));
    await service.sendTemplatedEmail({
      to: 'delegate@esn.org',
      templateKey: 'notify-new-question',
      locale: 'en',
      variables: getSampleEmailVariables('https://ga.example.org', 'Delegate'),
    });

    expect(transport.messages).toHaveLength(1);
    expect(transport.messages[0]?.from).toBe('"ESNAssemblyGA" <no-reply@test.local>');
  });
});
