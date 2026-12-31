import type { ApplicationDto, DraftDto, OpportunityDto, PostDto, TopicDto } from '@ga-app/shared';
import { apiAs } from '../../setup/api-client.js';
import { expectOk } from '../../setup/expect-ok.js';
import type { TestAppBundle } from '../../setup/test-app.js';
import { createStandardTopic, createTopicContext, type TopicContext } from '../../setup/topics.js';

/** Everything that belongs to "member" is written by `delegate_nl`. */
export interface TopicsFixtures {
  context: TopicContext;
  topic: TopicDto;
  otherTopic: TopicDto;
  question: PostDto;
  /** Another question, and one that was marked as the same. */
  original: PostDto;
  double: PostDto;
  draft: DraftDto;
  opportunity: OpportunityDto;
  /** An opportunity nobody applied for yet. */
  emptyOpportunity: OpportunityDto;
  rejected: ApplicationDto;
  approved: ApplicationDto;
}

export async function createTopicsFixtures(bundle: TestAppBundle): Promise<TopicsFixtures> {
  const [admin, member, subject] = await Promise.all([
    apiAs(bundle, 'admin'),
    apiAs(bundle, 'delegate_nl'),
    apiAs(bundle, 'delegate_it'),
  ]);
  const context = await createTopicContext(admin);
  const [topic, otherTopic] = await Promise.all([
    createStandardTopic(admin, context),
    createStandardTopic(admin, context),
  ]);
  const ask = (summary: string) =>
    expectOk(member<PostDto>('POST', `/topics/${topic.id}/posts`, { kind: 'QUESTION', summary }));
  const [question, original, double] = await Promise.all([
    ask('Open question'),
    ask('Original question'),
    ask('Double question'),
  ]);
  await expectOk(
    admin('POST', `/topics/${topic.id}/posts/${double.id}/duplicate`, { postId: original.id }),
  );
  const draft = await expectOk(
    member<DraftDto>('POST', '/drafts', { type: 'QUESTION', refId: topic.id, text: 'Unfinished' }),
  );

  const createOpportunity = (name: string) =>
    expectOk(
      admin<OpportunityDto>('POST', '/opportunities', {
        name,
        publishedSince: new Date(Date.now() - 1000).toISOString(),
      }),
    );
  const [opportunity, emptyOpportunity] = await Promise.all([
    createOpportunity('Board call'),
    createOpportunity('Empty call'),
  ]);
  const applications = `/opportunities/${opportunity.id}/applications`;
  const applyAndReview = async (applicant: typeof member, decision: 'approve' | 'reject') => {
    const { id } = await expectOk(
      applicant<ApplicationDto>('POST', applications, { motivation: 'Pick me' }),
    );
    return expectOk(
      admin<ApplicationDto>('POST', `${applications}/${id}/${decision}`, { reviewMessage: 'Hi' }),
    );
  };
  return {
    context,
    topic,
    otherTopic,
    question,
    original,
    double,
    draft,
    opportunity,
    emptyOpportunity,
    rejected: await applyAndReview(member, 'reject'),
    approved: await applyAndReview(subject, 'approve'),
  };
}
