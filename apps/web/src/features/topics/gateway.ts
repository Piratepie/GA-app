import type {
  AnswerDto,
  CreateLiveMessageInput,
  CreateTopicPayload,
  DraftDto,
  DraftType,
  LiveMessageDto,
  LiveMessageReportDto,
  QaOverviewDto,
  QuestionDto,
  QuestionInput,
  QuestionSort,
  QuestionsListDto,
  ReportAnsweredInput,
  SimilarQuestionDto,
  TopicDto,
  TopicSummaryDto,
  TopicsListDto,
  UserSummaryDto,
} from '@ga-app/shared';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { apiUrl } from '@/lib/basePath';
import type { ReactionTarget } from './domain/reactions';
import type { TopicAction, TopicListFilter } from './domain/topic';

export interface QuestionFilter {
  search: string;
  sort: QuestionSort;
  page: number;
}

export interface DraftValue {
  type: DraftType;
  refId: string;
  summary: string | null;
  text: string;
}

export type ReportDecision = { confirm: string } | { dismiss: string[] };

const topicPath = (id: string) => `/topics/${id}`;
const questionPath = (topicId: string, id: string) => `${topicPath(topicId)}/questions/${id}`;
const messagePath = (topicId: string, id: string) => `${topicPath(topicId)}/messages/${id}`;

function reactionPath(target: ReactionTarget): string {
  const { topicId, id } = target;
  switch (target.type) {
    case 'message':
      return `${messagePath(topicId, id)}/upvotes`;
    case 'question':
      return `${questionPath(topicId, id)}/upvotes`;
    case 'answer':
      return `${questionPath(topicId, target.questionId)}/answers/${id}/claps`;
  }
}

function toQuery(values: object): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== '' && value !== undefined) params.set(key, String(value));
  }
  return params.toString();
}

/** The address of the stream that tells what changes in a topic. */
export const topicEventsUrl = (id: string) => apiUrl(`/sse${topicPath(id)}`);

export const topicsGateway = {
  list: (filter: TopicListFilter) => apiGet<TopicsListDto>(`/topics?${toQuery(filter)}`),
  get: (id: string) => apiGet<TopicDto>(topicPath(id)),
  related: (id: string) => apiGet<{ related: TopicSummaryDto[] }>(`${topicPath(id)}/related`),
  overview: (filter: { eventId: string; archived: string }) =>
    apiGet<QaOverviewDto>(`/topics/overview?${toQuery(filter)}`),
  /** Creates a topic, or updates the one with the given id. */
  save: (id: string | undefined, { type, ...input }: CreateTopicPayload) =>
    id ? apiPut<TopicDto>(topicPath(id), input) : apiPost<TopicDto>('/topics', { type, ...input }),
  run: (id: string, action: TopicAction) => apiPost<TopicDto>(`${topicPath(id)}/${action}`),
  delete: (id: string) => apiDelete(topicPath(id)),
  setRelated: (id: string, otherId: string, linked: boolean) => {
    const path = `${topicPath(id)}/related/${otherId}`;
    return linked ? apiPost<unknown>(path) : apiDelete<unknown>(path);
  },
};

export const reactionsGateway = {
  people: (target: ReactionTarget) => apiGet<{ users: UserSummaryDto[] }>(reactionPath(target)),
  add: <T = unknown>(target: ReactionTarget) => apiPost<T>(reactionPath(target)),
  remove: (target: ReactionTarget) => apiDelete(reactionPath(target)),
};

export const questionsGateway = {
  list: (topicId: string, filter: QuestionFilter) =>
    apiGet<QuestionsListDto>(`${topicPath(topicId)}/questions?${toQuery(filter)}`),
  get: (topicId: string, id: string) => apiGet<QuestionDto>(questionPath(topicId, id)),
  similar: (topicId: string, text: string) =>
    apiPost<{ questions: SimilarQuestionDto[] }>('/topics/similar-questions', { topicId, text }),
  save: (topicId: string, id: string | undefined, input: QuestionInput) =>
    id
      ? apiPut<QuestionDto>(questionPath(topicId, id), input)
      : apiPost<QuestionDto>(`${topicPath(topicId)}/questions`, input),
  delete: (topicId: string, id: string) => apiDelete(questionPath(topicId, id)),
  saveAnswer: (topicId: string, questionId: string, id: string | undefined, text: string) => {
    const path = `${questionPath(topicId, questionId)}/answers`;
    return id ? apiPut<AnswerDto>(`${path}/${id}`, { text }) : apiPost<AnswerDto>(path, { text });
  },
  deleteAnswer: (topicId: string, questionId: string, id: string) =>
    apiDelete(`${questionPath(topicId, questionId)}/answers/${id}`),
};

export const draftsGateway = {
  list: (topicId: string) => apiGet<{ drafts: DraftDto[] }>(`/drafts?topicId=${topicId}`),
  /** Saves over the existing draft for the same question or answer, if there is one. */
  save: (id: string | undefined, value: DraftValue) =>
    id
      ? apiPut<DraftDto>(`/drafts/${id}`, { summary: value.summary, text: value.text })
      : apiPost<DraftDto>('/drafts', value),
  delete: (id: string) => apiDelete(`/drafts/${id}`),
};

export const messagesGateway = {
  list: (topicId: string) =>
    apiGet<{ messages: LiveMessageDto[] }>(`${topicPath(topicId)}/messages`),
  post: (topicId: string, input: CreateLiveMessageInput) =>
    apiPost<LiveMessageDto>(`${topicPath(topicId)}/messages`, input),
  setCompleted: (topicId: string, id: string, completed: boolean) =>
    apiPost<LiveMessageDto>(
      `${messagePath(topicId, id)}/${completed ? 'mark-complete' : 'undo-complete'}`,
    ),
  delete: (topicId: string, id: string) => apiDelete(messagePath(topicId, id)),
  deleteAndBan: (topicId: string, id: string) =>
    apiPost<unknown>(`${messagePath(topicId, id)}/delete-and-ban`),
  report: (topicId: string, id: string, input: ReportAnsweredInput) =>
    apiPost<LiveMessageDto>(`${messagePath(topicId, id)}/reports`, input),
  reports: (topicId: string) =>
    apiGet<{ reports: LiveMessageReportDto[] }>(`${topicPath(topicId)}/reports`),
  decideReports: (topicId: string, decision: ReportDecision) =>
    'confirm' in decision
      ? apiPost<unknown>(`${topicPath(topicId)}/reports/${decision.confirm}/confirm`)
      : apiPost<unknown>(`${topicPath(topicId)}/reports/dismiss`, { reportIds: decision.dismiss }),
};
