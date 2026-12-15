import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import type { Env } from '../../env.js';

export interface OutgoingMailMessage {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface MailSendResult {
  messageId: string;
}

export interface MailTransport {
  send(message: OutgoingMailMessage): Promise<MailSendResult>;
}

export class SmtpMailTransport implements MailTransport {
  private readonly transporter: ReturnType<typeof nodemailer.createTransport>;

  constructor(env: Env) {
    this.transporter = env.SMTP_URL
      ? nodemailer.createTransport(env.SMTP_URL)
      : nodemailer.createTransport({
          host: env.SMTP_HOST,
          port: env.SMTP_PORT,
          secure: env.SMTP_SECURE === 'true',
          ...(env.SMTP_USER
            ? {
                auth: {
                  user: env.SMTP_USER,
                  pass: env.SMTP_PASS ?? '',
                },
              }
            : {}),
        });
  }

  async send(message: OutgoingMailMessage): Promise<MailSendResult> {
    const info = await this.transporter.sendMail({
      from: message.from,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });
    return { messageId: info.messageId };
  }
}

export interface SentMemoryMail extends OutgoingMailMessage {
  messageId: string;
  sentAt: Date;
}

export class InMemoryMailTransport implements MailTransport {
  readonly messages: SentMemoryMail[] = [];

  async send(message: OutgoingMailMessage): Promise<MailSendResult> {
    const messageId = `<${crypto.randomUUID()}@memory.local>`;
    this.messages.push({
      ...message,
      messageId,
      sentAt: new Date(),
    });
    return { messageId };
  }

  clear(): void {
    this.messages.length = 0;
  }
}
