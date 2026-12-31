import type {
  CreateTopicPayload,
  DraftDto,
  DraftType,
  EditPostInput,
  PostDto,
  PostPayload,
  QaOverviewDto,
  SimilarQuestionDto,
  TopicDto,
  TopicSummaryDto,
  TopicsListDto,
  UserSummaryDto,
} from '@ga-app/shared';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { apiUrl } from '@/lib/basePath';
import type { TopicAction, TopicListFilter } from './domain/topic';

export interface DraftValue {
  type: DraftType;
  refId: string;
  summary: string | null;
  text: string;
}

const topicPath = (id: string) => `/topics/${id}`;
const postPath = (topicId: string, id: string) => `${topicPath(topicId)}/posts/${id}`;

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

export type PostStep =
  'mark-complete' | 'undo-complete' | 'discuss' | 'stop-discussing' | 'undo-duplicate';

export const postsGateway = {
  list: (topicId: string, search = '') =>
    apiGet<{ posts: PostDto[] }>(`${topicPath(topicId)}/posts?${toQuery({ search })}`),
  similar: (topicId: string, text: string) =>
    apiPost<{ questions: SimilarQuestionDto[] }>('/topics/similar-questions', { topicId, text }),
  create: (topicId: string, input: PostPayload) =>
    apiPost<PostDto>(`${topicPath(topicId)}/posts`, input),
  edit: (topicId: string, id: string, input: EditPostInput) =>
    apiPut<PostDto>(postPath(topicId, id), input),
  delete: (topicId: string, id: string) => apiDelete(postPath(topicId, id)),
  deleteAndBan: (topicId: string, id: string) =>
    apiPost<unknown>(`${postPath(topicId, id)}/delete-and-ban`),
  react: (topicId: string, id: string, isOn: boolean) =>
    isOn
      ? apiPost<PostDto>(`${postPath(topicId, id)}/reactions`)
      : apiDelete<PostDto>(`${postPath(topicId, id)}/reactions`),
  reactors: (topicId: string, id: string) =>
    apiGet<{ users: UserSummaryDto[] }>(`${postPath(topicId, id)}/reactions`),
  run: (topicId: string, id: string, step: PostStep) =>
    apiPost<PostDto>(`${postPath(topicId, id)}/${step}`),
  markDuplicate: (topicId: string, id: string, originalId: string) =>
    apiPost<PostDto>(`${postPath(topicId, id)}/duplicate`, { postId: originalId }),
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
