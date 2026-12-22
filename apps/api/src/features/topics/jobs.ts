import { realtimeChannels } from '../../core/realtime/hub.js';
import type { AppDeps } from '../../types.js';
import { TopicsRepository } from './repository.js';

const PUBLISHED_LOOKBACK_MS = 5 * 60_000;

/**
 * Runs every minute. Topics already behave as closed from `willCloseAt` on; this only records it
 * and tells open screens. It also awards the badge of topics that were scheduled for publication.
 */
export async function sweepTopics(deps: AppDeps, now = new Date()): Promise<void> {
  const repo = new TopicsRepository(deps.prisma);
  for (const topicId of await repo.closeExpired(now)) {
    deps.realtime.publish(realtimeChannels.topic(topicId), 'topic.updated', { topicId });
  }
  const since = new Date(now.getTime() - PUBLISHED_LOOKBACK_MS);
  for (const userId of await repo.subjectUserIdsPublishedBetween(since, now)) {
    await deps.badges.awardIfEligible(userId, 'RISING_STAR');
  }
}

export async function registerTopicJobs(deps: AppDeps): Promise<void> {
  await deps.jobs.schedule('topics-sweep', '* * * * *', () => sweepTopics(deps));
}
