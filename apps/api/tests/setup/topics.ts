import type { CreateTopicPayload, TopicDto } from '@ga-app/shared';
import type { ApiClient } from './api-client.js';
import { expectOk } from './expect-ok.js';

export interface TopicContext {
  categoryId: string;
  eventId: string;
}

export async function createTopicContext(admin: ApiClient): Promise<TopicContext> {
  const suffix = Math.random().toString(36).slice(2);
  const [category, event] = await Promise.all([
    expectOk(
      admin<{ id: string }>('POST', '/categories', { name: `Cat ${suffix}`, color: 'ESNcyan' }),
    ),
    expectOk(admin<{ id: string }>('POST', '/events', { name: `Event ${suffix}` })),
  ]);
  return { categoryId: category.id, eventId: event.id };
}

/** A published STANDARD topic about `delegate_it`. */
export function createStandardTopic(
  admin: ApiClient,
  context: TopicContext,
  payload: Partial<CreateTopicPayload> = {},
): Promise<TopicDto> {
  return expectOk(
    admin<TopicDto>('POST', '/topics', {
      type: 'STANDARD',
      name: 'Candidate for treasurer',
      publishedSince: new Date(Date.now() - 1000).toISOString(),
      subjects: [{ type: 'USER', userId: 'delegate_it' }],
      ...context,
      ...payload,
    }),
  );
}

/** A published LIVE topic that is open for messages. */
export async function createLiveTopic(
  admin: ApiClient,
  context: TopicContext,
  payload: Partial<CreateTopicPayload> = {},
): Promise<TopicDto> {
  const { id } = await createStandardTopic(admin, context, {
    type: 'LIVE',
    name: 'Plenary questions',
    opensByHand: true,
    mustBeSigned: false,
    appreciations: true,
    ...payload,
  });
  return expectOk(admin<TopicDto>('POST', `/topics/${id}/open`));
}
