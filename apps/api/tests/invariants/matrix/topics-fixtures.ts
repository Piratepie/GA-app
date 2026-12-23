import type {
  AnswerDto,
  ApplicationDto,
  DraftDto,
  LiveMessageDto,
  LiveMessageReportDto,
  OpportunityDto,
  QuestionDto,
  TopicDto,
} from '@ga-app/shared';
import { apiAs } from '../../setup/api-client.js';
import { expectOk } from '../../setup/expect-ok.js';
import type { TestAppBundle } from '../../setup/test-app.js';
import {
  createLiveTopic,
  createStandardTopic,
  createTopicContext,
  type TopicContext,
} from '../../setup/topics.js';

/** Everything that belongs to "member" is written by `delegate_nl`; `delegate_it` answers. */
export interface TopicsFixtures {
  context: TopicContext;
  topic: TopicDto;
  otherTopic: TopicDto;
  live: TopicDto;
  question: QuestionDto;
  answered: QuestionDto;
  answer: AnswerDto;
  message: LiveMessageDto;
  /** `delegate_it` says that `message` was answered before. */
  report: LiveMessageReportDto;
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
  const [topic, otherTopic, live] = await Promise.all([
    createStandardTopic(admin, context),
    createStandardTopic(admin, context),
    createLiveTopic(admin, context),
  ]);
  const ask = (summary: string) =>
    expectOk(member<QuestionDto>('POST', `/topics/${topic.id}/questions`, { summary }));
  const [question, answered] = await Promise.all([ask('Open question'), ask('Answered question')]);
  const answer = await expectOk(
    subject<AnswerDto>('POST', `/topics/${topic.id}/questions/${answered.id}/answers`, {
      text: 'My answer',
    }),
  );
  const message = await expectOk(
    member<LiveMessageDto>('POST', `/topics/${live.id}/messages`, {
      type: 'QUESTION',
      summary: 'Live question',
    }),
  );
  await expectOk(
    subject('POST', `/topics/${live.id}/messages/${message.id}/reports`, { note: 'Yesterday' }),
  );
  const { reports } = await expectOk(
    admin<{ reports: LiveMessageReportDto[] }>('GET', `/topics/${live.id}/reports`),
  );
  const [report] = reports;
  if (!report) throw new Error('The report was not stored');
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
    live,
    question,
    answered,
    answer,
    message,
    report,
    draft,
    opportunity,
    emptyOpportunity,
    rejected: await applyAndReview(member, 'reject'),
    approved: await applyAndReview(subject, 'approve'),
  };
}
