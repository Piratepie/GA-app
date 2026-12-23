import type { EmailTemplateKey } from '@ga-app/shared';
import { type Job, type JobResult, PgBoss } from 'pg-boss';
import type { Logger } from 'pino';
import type { MailService } from '../mail/service.js';

export interface SendEmailJob {
  to: string;
  templateKey: EmailTemplateKey;
  locale?: string;
  variables: Record<string, string>;
}

export interface JobQueue {
  start(): Promise<void>;
  stop(): Promise<void>;
  enqueueEmail(payload: SendEmailJob): Promise<string | null>;
  schedule(name: string, cron: string, handler: () => Promise<void>): Promise<void>;
  /** Runs a scheduled job once more, at the given moment. */
  runAt(name: string, at: Date): Promise<void>;
}

const EMAIL_QUEUE_NAME = 'email';
const EMAIL_BATCH_SIZE = 20;

export class PgBossJobQueue implements JobQueue {
  private readonly boss: PgBoss;
  private readonly mailService: MailService;
  private readonly logger: Logger;
  private started = false;

  constructor(databaseUrl: string, mailService: MailService, logger: Logger) {
    this.boss = new PgBoss({
      connectionString: databaseUrl,
      schema: 'pgboss',
    });
    this.mailService = mailService;
    this.logger = logger;
    this.boss.on('error', (err: Error) => {
      this.logger.error({ err }, 'pg-boss runtime error');
    });
  }

  async start(): Promise<void> {
    if (this.started) return;
    await this.boss.start();
    await this.boss.createQueue(EMAIL_QUEUE_NAME, {
      retryLimit: 3,
      retryDelay: 30,
      retryBackoff: true,
    });
    // One e-mail at a time would take minutes to reach everybody when a vote opens. Every e-mail in
    // a batch succeeds or fails by itself, so a retry never sends the others twice.
    await this.boss.work<SendEmailJob>(
      EMAIL_QUEUE_NAME,
      {
        batchSize: EMAIL_BATCH_SIZE,
        burstWhenBatchFull: true,
        pollingIntervalSeconds: 1,
        perJobResults: true,
      },
      (jobs) => Promise.all(jobs.map((job) => this.sendEmail(job))),
    );
    this.started = true;
    this.logger.info('pg-boss job queue started');
  }

  private async sendEmail(job: Job<SendEmailJob>): Promise<JobResult> {
    try {
      await this.mailService.sendTemplatedEmail(job.data);
      return { id: job.id, status: 'completed' };
    } catch (err) {
      this.logger.warn(
        { err, jobId: job.id, templateKey: job.data.templateKey },
        'Could not send an e-mail; it will be tried again',
      );
      return {
        id: job.id,
        status: 'failed',
        output: { message: err instanceof Error ? err.message : 'Unknown error' },
      };
    }
  }

  async stop(): Promise<void> {
    if (!this.started) return;
    await this.boss.stop({ graceful: true, timeout: 5000 });
    this.started = false;
  }

  async enqueueEmail(payload: SendEmailJob): Promise<string | null> {
    if (!this.started) {
      await this.start();
    }
    return this.boss.send(EMAIL_QUEUE_NAME, payload);
  }

  async schedule(name: string, cron: string, handler: () => Promise<void>): Promise<void> {
    if (!this.started) {
      await this.start();
    }
    await this.boss.createQueue(name);
    await this.boss.schedule(name, cron, {});
    await this.boss.work(name, async () => {
      await handler();
    });
  }

  async runAt(name: string, at: Date): Promise<void> {
    if (!this.started) {
      await this.start();
    }
    await this.boss.send(name, {}, { startAfter: at });
  }
}

export class InMemoryJobQueue implements JobQueue {
  readonly emailJobs: SendEmailJob[] = [];
  readonly scheduledHandlers = new Map<string, { cron: string; handler: () => Promise<void> }>();

  async start(): Promise<void> {
    // No-op in test mode
  }

  async stop(): Promise<void> {
    // No-op in test mode
  }

  async enqueueEmail(payload: SendEmailJob): Promise<string | null> {
    this.emailJobs.push(payload);
    return `mem-email-${this.emailJobs.length}`;
  }

  async schedule(name: string, cron: string, handler: () => Promise<void>): Promise<void> {
    this.scheduledHandlers.set(name, { cron, handler });
  }
  async runAt(_name: string, _at: Date): Promise<void> {
    // Tests call the handler themselves
  }
}
