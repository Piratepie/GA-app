import pino from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { PgBossJobQueue } from '../../src/core/jobs/queue.js';
import type { MailService } from '../../src/core/mail/service.js';

describe('E-mail queue (pg-boss on PostgreSQL 18)', () => {
  it('delivers a burst quickly, and one failure does not repeat the others', async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    const sent: string[] = [];
    const mail: Pick<MailService, 'sendTemplatedEmail'> = {
      sendTemplatedEmail: async ({ to }) => {
        if (to === 'broken@example.org') throw new Error('Mailbox unavailable');
        sent.push(to);
        return { sentTo: to, messageId: to };
      },
    };
    const queue = new PgBossJobQueue(dbUrl, mail as MailService, pino({ level: 'silent' }));
    await queue.start();
    try {
      const recipients = Array.from({ length: 50 }, (_, i) => `member${i}@example.org`);
      await Promise.all(
        [...recipients, 'broken@example.org'].map((to) =>
          queue.enqueueEmail({
            to,
            templateKey: 'notify-voting-open',
            locale: 'en',
            variables: { user: 'A', title: 'B', url: 'https://example.org' },
          }),
        ),
      );
      await vi.waitFor(() => expect(sent).toHaveLength(50), { timeout: 10_000, interval: 100 });
      expect(new Set(sent)).toEqual(new Set(recipients));
    } finally {
      await queue.stop();
    }
  });
});
