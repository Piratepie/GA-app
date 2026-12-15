import { EMAIL_TEMPLATE_KEY_TO_PRISMA, type EmailTemplateKey } from '@ga-app/shared';
import type { Logger } from 'pino';
import type { Env } from '../../env.js';
import type {
  PrismaClient,
  EmailTemplateKey as PrismaEmailTemplateKeyEnum,
} from '../../generated/prisma/client.js';
import { badGateway } from '../errors.js';
import { DEFAULT_EMAIL_TEMPLATES } from './default-templates.js';
import { type RenderedEmail, renderEmailTemplate } from './renderer.js';
import type { MailTransport } from './transport.js';

export interface SendTemplatedEmailParams {
  to: string;
  templateKey: EmailTemplateKey;
  locale?: string;
  variables: Record<string, string>;
}

export class MailService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly transport: MailTransport,
    private readonly env: Env,
    private readonly logger: Logger,
  ) {}

  async resolveTemplate(
    templateKey: EmailTemplateKey,
    locale = 'en',
  ): Promise<{ subject: string; bodyMjml: string }> {
    const prismaKey = EMAIL_TEMPLATE_KEY_TO_PRISMA[templateKey] as PrismaEmailTemplateKeyEnum;

    const exact = await this.prisma.emailTemplate.findUnique({
      where: { key_locale: { key: prismaKey, locale } },
      select: { subject: true, bodyMjml: true },
    });
    if (exact) return exact;

    if (locale !== 'en') {
      const english = await this.prisma.emailTemplate.findUnique({
        where: { key_locale: { key: prismaKey, locale: 'en' } },
        select: { subject: true, bodyMjml: true },
      });
      if (english) return english;
    }

    const fallback = DEFAULT_EMAIL_TEMPLATES[templateKey];
    return { subject: fallback.subject, bodyMjml: fallback.bodyMjml };
  }

  async renderTemplate(
    templateKey: EmailTemplateKey,
    locale: string,
    variables: Record<string, string>,
  ): Promise<RenderedEmail> {
    const tpl = await this.resolveTemplate(templateKey, locale);
    return renderEmailTemplate(tpl.subject, tpl.bodyMjml, variables, { strict: false });
  }

  async sendTemplatedEmail(
    params: SendTemplatedEmailParams,
  ): Promise<{ sentTo: string; messageId: string }> {
    const locale = params.locale ?? 'en';
    const rendered = await this.renderTemplate(params.templateKey, locale, params.variables);
    const config = await this.prisma.appConfiguration.findUnique({
      where: { id: 1 },
      select: { appTitle: true },
    });

    const fromHeader = this.formatFromHeader(config?.appTitle);

    try {
      const res = await this.transport.send({
        from: fromHeader,
        to: params.to,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      });
      return { sentTo: params.to, messageId: res.messageId };
    } catch (err) {
      this.logger.error({ err, templateKey: params.templateKey }, 'SMTP email delivery failed');
      throw badGateway('SMTP_SEND_FAILED', 'Failed to send email via SMTP server');
    }
  }

  private formatFromHeader(appTitle?: string | null): string {
    const configured = this.env.MAIL_FROM.trim();
    if (!appTitle) return configured;
    const match = configured.match(/<([^>]+)>/);
    const address = match?.[1] ?? configured;
    let safeTitle = '';
    for (let i = 0; i < appTitle.length; i += 1) {
      const ch = appTitle[i] ?? '';
      const code = appTitle.charCodeAt(i);
      if (code <= 0x1f || code === 0x7f || code === 0x2028 || code === 0x2029) continue;
      if (ch === '"' || ch === '\\' || ch === '<' || ch === '>') continue;
      safeTitle += ch;
    }
    safeTitle = safeTitle.trim();
    if (!safeTitle) return configured;
    return `"${safeTitle}" <${address}>`;
  }
}
