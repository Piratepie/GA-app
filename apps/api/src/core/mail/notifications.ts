import type { Logger } from 'pino';
import type { Env } from '../../env.js';
import type { JobQueue, SendEmailJob } from '../jobs/queue.js';

const PARALLELISM = 10;

/** Queues e-mails. A mail problem is logged and never fails the action that caused the e-mail. */
export async function queueEmails(
  deps: { jobs: JobQueue; logger: Logger },
  emails: readonly SendEmailJob[],
): Promise<void> {
  let failed = 0;
  for (let i = 0; i < emails.length; i += PARALLELISM) {
    const results = await Promise.allSettled(
      emails.slice(i, i + PARALLELISM).map((email) => deps.jobs.enqueueEmail(email)),
    );
    failed += results.filter((result) => result.status === 'rejected').length;
  }
  if (failed > 0) {
    deps.logger.warn({ template: emails[0]?.templateKey, failed }, 'Could not queue e-mails');
  }
}

export function webUrl(deps: { env: Pick<Env, 'APP_ORIGIN'> }, path: string): string {
  return `${deps.env.APP_ORIGIN.replace(/\/+$/, '')}${path}`;
}
