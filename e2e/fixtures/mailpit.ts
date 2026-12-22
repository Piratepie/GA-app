import { e2eEnv } from './env.js';

export interface MailpitAddress {
  Name: string;
  Address: string;
}

export interface MailpitMessageSummary {
  ID: string;
  MessageID: string;
  From: MailpitAddress;
  To: MailpitAddress[];
  Subject: string;
  Created: string;
  Snippet: string;
}

export interface MailpitMessageDetail {
  ID: string;
  MessageID: string;
  From: MailpitAddress;
  To: MailpitAddress[];
  Subject: string;
  Date: string;
  Text: string;
  HTML: string;
}

export interface WaitForEmailOptions {
  to?: string;
  subjectContains?: string;
  bodyContains?: string;
  receivedAfter?: Date;
  timeoutMs?: number;
}

export class MailpitClient {
  readonly baseUrl: string;

  constructor(baseUrl = e2eEnv.mailpitUrl) {
    this.baseUrl = baseUrl;
  }

  async clearAll(): Promise<void> {
    const res = await fetch(`${this.baseUrl}/api/v1/messages`, { method: 'DELETE' });
    if (!res.ok) {
      throw new Error(`Mailpit DELETE /api/v1/messages failed: HTTP ${res.status}`);
    }
  }

  async listMessages(limit = 50): Promise<MailpitMessageSummary[]> {
    const res = await fetch(`${this.baseUrl}/api/v1/messages?limit=${limit}`);
    if (!res.ok) {
      throw new Error(`Mailpit GET /api/v1/messages failed: HTTP ${res.status}`);
    }
    const json = (await res.json()) as { messages?: MailpitMessageSummary[] };
    return json.messages ?? [];
  }

  async getMessage(id: string): Promise<MailpitMessageDetail> {
    const res = await fetch(`${this.baseUrl}/api/v1/message/${encodeURIComponent(id)}`);
    if (!res.ok) {
      throw new Error(`Mailpit GET /api/v1/message/${id} failed: HTTP ${res.status}`);
    }
    return (await res.json()) as MailpitMessageDetail;
  }

  async waitForEmail(options: WaitForEmailOptions): Promise<MailpitMessageDetail> {
    const timeoutMs = options.timeoutMs ?? 15_000;
    const deadline = Date.now() + timeoutMs;

    while (Date.now() <= deadline) {
      const summaries = await this.listMessages(100);
      for (const summary of summaries) {
        if (options.receivedAfter) {
          const createdMs = Date.parse(summary.Created);
          if (Number.isFinite(createdMs) && createdMs < options.receivedAfter.getTime() - 2_000) {
            continue;
          }
        }
        if (options.to) {
          const expectedTo = options.to.toLowerCase();
          const hasTo = summary.To.some((addr) => addr.Address.toLowerCase() === expectedTo);
          if (!hasTo) continue;
        }
        if (
          options.subjectContains &&
          !summary.Subject.toLowerCase().includes(options.subjectContains.toLowerCase())
        ) {
          continue;
        }
        const detail = await this.getMessage(summary.ID);
        if (options.bodyContains) {
          const needle = options.bodyContains.toLowerCase();
          const haystack = `${detail.HTML}\n${detail.Text}`.toLowerCase();
          if (!haystack.includes(needle)) continue;
        }
        return detail;
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    const current = await this.listMessages(20);
    const preview = current
      .map((m) => `[${m.ID}] to=${m.To.map((t) => t.Address).join(',')} subj="${m.Subject}"`)
      .join('\n');
    throw new Error(
      `Timed out after ${timeoutMs}ms waiting for email matching ${JSON.stringify(options)}.\n` +
        `Current Mailpit inbox (${current.length} messages):\n${preview || '(empty)'}`,
    );
  }

  async assertNoEmail(options: {
    to?: string;
    subjectContains?: string;
    bodyContains?: string;
    receivedAfter?: Date;
    waitMs?: number;
  }): Promise<void> {
    const waitMs = options.waitMs ?? 2_000;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    const summaries = await this.listMessages(100);
    for (const summary of summaries) {
      if (options.receivedAfter) {
        const createdMs = Date.parse(summary.Created);
        if (Number.isFinite(createdMs) && createdMs < options.receivedAfter.getTime() - 2_000) {
          continue;
        }
      }
      if (options.to) {
        const expectedTo = options.to.toLowerCase();
        if (!summary.To.some((addr) => addr.Address.toLowerCase() === expectedTo)) {
          continue;
        }
      }
      if (
        options.subjectContains &&
        !summary.Subject.toLowerCase().includes(options.subjectContains.toLowerCase())
      ) {
        continue;
      }
      if (options.bodyContains) {
        const detail = await this.getMessage(summary.ID);
        const haystack = `${detail.HTML}\n${detail.Text}`.toLowerCase();
        if (!haystack.includes(options.bodyContains.toLowerCase())) {
          continue;
        }
      }
      throw new Error(
        `Expected NO email matching ${JSON.stringify(options)}, but found [${summary.ID}] ` +
          `to=${summary.To.map((t) => t.Address).join(',')} subj="${summary.Subject}"`,
      );
    }
  }
}
