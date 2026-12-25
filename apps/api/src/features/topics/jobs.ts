import { isModuleEnabled } from '../../core/modules/registry.js';
import { realtimeChannels } from '../../core/realtime/hub.js';
import type { AppDeps } from '../../types.js';
import { TopicsRepository } from './repository.js';
import { TOPICS_SWEEP_JOB, TopicsService } from './service.js';

const PUBLISHED_LOOKBACK_MS = 5 * 60_000;

/**
 * Runs every minute. Topics already behave as open from `willOpenAt` and as closed from
 * `willCloseAt` on; this only records it, tells open screens and, for an opening, the followers. It also awards the badge of topics that were scheduled for publication.
 */
export async function sweepTopics(deps: AppDeps, now = new Date()): Promise<void> {
  const repo = new TopicsRepository(deps.prisma);
  const service = new TopicsService(repo, deps);
  // Nobody can open the link while topics are switched off
  const isEnabled = await isModuleEnabled(deps.prisma, 'topics');
  for (const topic of isEnabled ? await repo.openPlanned(now) : []) {
    service.publish(topic.id, 'topic.updated');
    await service.notifyFollowers(topic, 'topic.opened');
  }
  for (const topicId of await repo.closeExpired(now)) {
    deps.realtime.publish(realtimeChannels.topic(topicId), 'topic.updated', { topicId });
  }
  const since = new Date(now.getTime() - PUBLISHED_LOOKBACK_MS);
  for (const userId of await repo.subjectUserIdsPublishedBetween(since, now)) {
    await deps.badges.awardIfEligible(userId, 'RISING_STAR');
  }
}

const ANONYMOUS_AUTHOR_DAYS = 30;
const DAY_MS = 24 * 60 * 60_000;

/**
 * Runs every night. A moderator can ban the author of an anonymous message until 30 days after the
 * topic closed. After that nobody needs to know who it was, so the database forgets it too.
 */
export async function forgetAnonymousAuthors(deps: AppDeps, now = new Date()): Promise<void> {
  const cutoff = new Date(now.getTime() - ANONYMOUS_AUTHOR_DAYS * DAY_MS);
  const messages = await new TopicsRepository(deps.prisma).forgetAnonymousAuthors(cutoff);
  if (messages > 0) deps.logger.info({ messages }, 'Forgot who wrote old anonymous messages');
}

export async function registerTopicJobs(deps: AppDeps): Promise<void> {
  await deps.jobs.schedule(TOPICS_SWEEP_JOB, '* * * * *', () => sweepTopics(deps));
  await deps.jobs.schedule('topics-forget-authors', '45 3 * * *', () =>
    forgetAnonymousAuthors(deps),
  );
}
