import type { AppDeps } from '../../types.js';
import type { SendEmailJob } from '../jobs/queue.js';

const PARALLELISM = 10;

/** Queues e-mails. A mail problem is logged and never fails the action that caused the e-mail. */
export async function queueEmails(
  deps: Pick<AppDeps, 'jobs' | 'logger'>,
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

export function webUrl(deps: Pick<AppDeps, 'env'>, path: string): string {
  return `${deps.env.APP_ORIGIN.replace(/\/+$/, '')}${path}`;
}
