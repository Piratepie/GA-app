import type {
  AnswerDto,
  CreateLiveMessageInput,
  CreateTopicPayload,
  DraftDto,
  DraftType,
  LiveMessageDto,
  LiveMessageEventDto,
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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { apiUrl } from '@/lib/basePath';
import { useEventSource, useEventSourceConnected } from '@/lib/useEventSource';

const POLL_INTERVAL_MS = 30_000;
/** Reports are not in the event stream, because everybody can listen to that. */
const REPORTS_INTERVAL_MS = 10_000;

export const topicKeys = {
  all: ['topics'] as const,
  lists: ['topics', 'list'] as const,
  topic: (id: string) => ['topics', 'detail', id] as const,
  questions: (id: string) => ['topics', 'detail', id, 'questions'] as const,
  messages: (id: string) => ['topics', 'detail', id, 'messages'] as const,
  reports: (id: string) => ['topics', 'detail', id, 'reports'] as const,
};

const base = (id: string) => `/topics/${id}`;

// --- Topics ------------------------------------------------------------------------------------

/** As in the address bar: plain text, where an empty value means "do not filter". */
export interface TopicListFilter {
  search: string;
  type?: string;
  categoryId?: string;
  eventId?: string;
  archived?: string;
  sort?: string;
  page?: string;
  pageSize?: number;
}

function toQuery(values: object): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== '' && value !== undefined) params.set(key, String(value));
  }
  return params.toString();
}

export function useTopics(filter: TopicListFilter) {
  return useQuery({
    queryKey: [...topicKeys.lists, filter],
    queryFn: () => apiGet<TopicsListDto>(`/topics?${toQuery(filter)}`),
    placeholderData: (previous) => previous,
  });
}

export function useTopic(id: string) {
  const sseConnected = useEventSourceConnected(apiUrl(`/sse/topics/${id}`));
  return useQuery({
    queryKey: topicKeys.topic(id),
    queryFn: () => apiGet<TopicDto>(base(id)),
    // Server-Sent Events deliver changes at once; polling only covers a blocked stream.
    refetchInterval: sseConnected ? false : POLL_INTERVAL_MS,
  });
}

export function useRelatedTopics(id: string) {
  return useQuery({
    queryKey: [...topicKeys.topic(id), 'related'],
    queryFn: () => apiGet<{ related: TopicSummaryDto[] }>(`${base(id)}/related`),
  });
}

function useTopicsMutation<TInput, TOutput>(mutationFn: (input: TInput) => Promise<TOutput>) {
  const queryClient = useQueryClient();
  return useMutation<TOutput, Error, TInput>({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: topicKeys.all }),
  });
}

/** Creates a topic, or updates the one with the given id. */
export function useSaveTopic(id: string | undefined) {
  return useTopicsMutation(({ type, ...input }: CreateTopicPayload) =>
    id ? apiPut<TopicDto>(base(id), input) : apiPost<TopicDto>('/topics', { type, ...input }),
  );
}

export type TopicAction = 'open' | 'close' | 'archive' | 'unarchive' | 'duplicate';

export function useTopicAction(id: string) {
  return useTopicsMutation((action: TopicAction) => apiPost<TopicDto>(`${base(id)}/${action}`));
}

export function useDeleteTopic(id: string) {
  const queryClient = useQueryClient();
  return useMutation<void, Error, void>({
    mutationFn: () => apiDelete(base(id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: topicKeys.lists }),
  });
}

export function useSetRelated(id: string) {
  return useTopicsMutation(({ otherId, linked }: { otherId: string; linked: boolean }) =>
    linked
      ? apiPost<unknown>(`${base(id)}/related/${otherId}`)
      : apiDelete<unknown>(`${base(id)}/related/${otherId}`),
  );
}

// --- Questions and answers ---------------------------------------------------------------------

export interface QuestionFilter {
  search: string;
  sort: QuestionSort;
  page: number;
}

export function useQuestions(topicId: string, filter: QuestionFilter) {
  return useQuery({
    queryKey: [...topicKeys.questions(topicId), filter],
    queryFn: () => apiGet<QuestionsListDto>(`${base(topicId)}/questions?${toQuery(filter)}`),
    placeholderData: (previous) => previous,
  });
}

/** One question by itself, for links that point at it. */
export function useQuestion(topicId: string, id: string) {
  return useQuery({
    queryKey: [...topicKeys.questions(topicId), 'one', id],
    queryFn: () => apiGet<QuestionDto>(questionPath(topicId, id)),
  });
}

export function useQaOverview(filter: { eventId: string; archived: string }) {
  return useQuery({
    queryKey: [...topicKeys.all, 'overview', filter],
    queryFn: () => apiGet<QaOverviewDto>(`/topics/overview?${toQuery(filter)}`),
    placeholderData: (previous) => previous,
  });
}

/** Written questions that look like `text`, which somebody is typing in this topic. */
export function useSimilarQuestions(topicId: string, text: string, enabled: boolean) {
  return useQuery({
    queryKey: [...topicKeys.all, 'similar', topicId, text],
    queryFn: () =>
      apiPost<{ questions: SimilarQuestionDto[] }>('/topics/similar-questions', { topicId, text }),
    enabled,
    placeholderData: (previous) => previous,
    // Only a hint: a failure must not get in the way of asking.
    retry: false,
  });
}

function useQuestionsMutation<TInput, TOutput>(
  topicId: string,
  mutationFn: (input: TInput) => Promise<TOutput>,
) {
  const queryClient = useQueryClient();
  return useMutation<TOutput, Error, TInput>({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: topicKeys.questions(topicId) }),
  });
}

const questionPath = (topicId: string, id: string) => `${base(topicId)}/questions/${id}`;

export function useSaveQuestion(topicId: string, id?: string) {
  return useQuestionsMutation(topicId, (input: QuestionInput) =>
    id
      ? apiPut<QuestionDto>(questionPath(topicId, id), input)
      : apiPost<QuestionDto>(`${base(topicId)}/questions`, input),
  );
}

export function useDeleteQuestion(topicId: string, id: string) {
  return useQuestionsMutation(topicId, () => apiDelete(questionPath(topicId, id)));
}

export function useSaveAnswer(topicId: string, questionId: string, id?: string) {
  const path = `${questionPath(topicId, questionId)}/answers`;
  return useQuestionsMutation(topicId, (text: string) =>
    id ? apiPut<AnswerDto>(`${path}/${id}`, { text }) : apiPost<AnswerDto>(path, { text }),
  );
}

export function useDeleteAnswer(topicId: string, questionId: string, id: string) {
  return useQuestionsMutation(topicId, () =>
    apiDelete(`${questionPath(topicId, questionId)}/answers/${id}`),
  );
}

/** Upvotes and claps: `path` is the collection of reactions, below /topics/{id}. */
export function useReaction(topicId: string, path: string) {
  return useQuestionsMutation(topicId, (active: boolean) =>
    active
      ? apiPost<unknown>(`${base(topicId)}/${path}`)
      : apiDelete<unknown>(`${base(topicId)}/${path}`),
  );
}

export function useReactors(topicId: string, path: string) {
  return useQuery({
    queryKey: [...topicKeys.topic(topicId), 'reactors', path],
    queryFn: () => apiGet<{ users: UserSummaryDto[] }>(`${base(topicId)}/${path}`),
    staleTime: 0,
  });
}

/** Refreshes a STANDARD topic when somebody asks, answers or reacts. */
export function useStandardTopicUpdates(topicId: string): void {
  const queryClient = useQueryClient();
  const refreshTopic = () =>
    void queryClient.invalidateQueries({ queryKey: topicKeys.topic(topicId) });
  const refreshQuestions = () =>
    void queryClient.invalidateQueries({ queryKey: topicKeys.questions(topicId) });
  useEventSource(
    apiUrl(`/sse/topics/${topicId}`),
    {
      'topic.updated': refreshTopic,
      'topic.deleted': refreshTopic,
      'question.updated': refreshQuestions,
    },
    refreshTopic,
  );
}

// --- Drafts ------------------------------------------------------------------------------------

const draftsKey = (topicId: string) => ['drafts', topicId] as const;

export function useDrafts(topicId: string) {
  return useQuery({
    queryKey: draftsKey(topicId),
    queryFn: () => apiGet<{ drafts: DraftDto[] }>(`/drafts?topicId=${topicId}`),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export interface DraftValue {
  type: DraftType;
  refId: string;
  summary: string | null;
  text: string;
}

/** Saves over the existing draft for the same question or answer, if there is one. */
export function useSaveDraft(topicId: string) {
  const queryClient = useQueryClient();
  return useMutation<DraftDto, Error, { id: string | undefined; value: DraftValue }>({
    mutationFn: ({ id, value }) =>
      id
        ? apiPut<DraftDto>(`/drafts/${id}`, { summary: value.summary, text: value.text })
        : apiPost<DraftDto>('/drafts', value),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: draftsKey(topicId) }),
  });
}

export function useDeleteDraft(topicId: string) {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: (id) => apiDelete(`/drafts/${id}`),
    onSettled: () => queryClient.invalidateQueries({ queryKey: draftsKey(topicId) }),
  });
}

// --- Live messages -----------------------------------------------------------------------------

interface MessagesDto {
  messages: LiveMessageDto[];
}

/** Adds a message, or replaces it while keeping what only concerns the current user. */
export function upsertMessage(
  data: MessagesDto | undefined,
  message: LiveMessageEventDto & Partial<LiveMessageDto>,
): MessagesDto | undefined {
  if (!data) return data;
  const existing = data.messages.find((item) => item.id === message.id);
  const merged: LiveMessageDto = {
    isOwn: false,
    hasUpvoted: false,
    hasReported: false,
    ...existing,
    ...message,
  };
  return {
    messages: existing
      ? data.messages.map((item) => (item === existing ? merged : item))
      : [merged, ...data.messages],
  };
}

export function useMessages(topicId: string, enabled: boolean) {
  const sseConnected = useEventSourceConnected(apiUrl(`/sse/topics/${topicId}`));
  return useQuery({
    queryKey: topicKeys.messages(topicId),
    queryFn: () => apiGet<MessagesDto>(`${base(topicId)}/messages`),
    enabled,
    refetchInterval: sseConnected ? false : POLL_INTERVAL_MS,
  });
}

function useMessageMutation<TInput>(
  topicId: string,
  mutationFn: (input: TInput) => Promise<LiveMessageDto>,
) {
  const queryClient = useQueryClient();
  return useMutation<LiveMessageDto, Error, TInput>({
    mutationFn,
    onSuccess: (message) => {
      queryClient.setQueryData<MessagesDto>(topicKeys.messages(topicId), (old) =>
        upsertMessage(old, message),
      );
    },
  });
}

const messagePath = (topicId: string, id: string) => `${base(topicId)}/messages/${id}`;

export function usePostMessage(topicId: string) {
  return useMessageMutation(topicId, (input: CreateLiveMessageInput) =>
    apiPost<LiveMessageDto>(`${base(topicId)}/messages`, input),
  );
}

export function useCompleteMessage(topicId: string, id: string) {
  return useMessageMutation(topicId, (completed: boolean) =>
    apiPost<LiveMessageDto>(
      `${messagePath(topicId, id)}/${completed ? 'mark-complete' : 'undo-complete'}`,
    ),
  );
}

export function useUpvoteMessage(topicId: string, message: LiveMessageDto) {
  return useMessageMutation(topicId, async (upvoted: boolean) => {
    const path = `${messagePath(topicId, message.id)}/upvotes`;
    if (upvoted) return apiPost<LiveMessageDto>(path);
    await apiDelete(path);
    // The new count arrives over the event stream; this only makes the button respond at once.
    return {
      ...message,
      hasUpvoted: false,
      numOfUpvotes: Math.max(0, message.numOfUpvotes - 1),
    };
  });
}

export function useReportAnswered(topicId: string, id: string) {
  return useMessageMutation(topicId, (input: ReportAnsweredInput) =>
    apiPost<LiveMessageDto>(`${messagePath(topicId, id)}/reports`, input),
  );
}

/** What moderators still have to look at. */
export function useReports(topicId: string) {
  return useQuery({
    queryKey: topicKeys.reports(topicId),
    queryFn: () => apiGet<{ reports: LiveMessageReportDto[] }>(`${base(topicId)}/reports`),
    refetchInterval: REPORTS_INTERVAL_MS,
  });
}

export type ReportDecision = { confirm: string } | { dismiss: string[] };

export function useDecideReports(topicId: string) {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, ReportDecision>({
    mutationFn: (decision) =>
      'confirm' in decision
        ? apiPost(`${base(topicId)}/reports/${decision.confirm}/confirm`)
        : apiPost(`${base(topicId)}/reports/dismiss`, { reportIds: decision.dismiss }),
    // Also after a failure: somebody else in the team may have decided already.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: topicKeys.reports(topicId) }),
        queryClient.invalidateQueries({ queryKey: topicKeys.messages(topicId) }),
      ]),
  });
}

export function useDeleteMessage(topicId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, { ban: boolean }>({
    mutationFn: ({ ban }) =>
      ban
        ? apiPost(`${messagePath(topicId, id)}/delete-and-ban`)
        : apiDelete(messagePath(topicId, id)),
    onSuccess: () => {
      queryClient.setQueryData<MessagesDto>(
        topicKeys.messages(topicId),
        (old) => old && { messages: old.messages.filter((item) => item.id !== id) },
      );
    },
  });
}

function hasMessage(data: unknown): data is { message: LiveMessageEventDto } {
  return typeof data === 'object' && data !== null && 'message' in data;
}

function hasMessageId(data: unknown): data is { messageId: string } {
  return typeof data === 'object' && data !== null && 'messageId' in data;
}

/**
 * Keeps the live wall current. Events carry the whole message, so hundreds of open phones do not
 * all ask the server for the list again after every post.
 */
export function useLiveTopicUpdates(topicId: string, enabled: boolean): void {
  const queryClient = useQueryClient();
  const key = topicKeys.messages(topicId);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: topicKeys.topic(topicId) });

  const upsert = (data: unknown) => {
    if (!hasMessage(data)) return;
    queryClient.setQueryData<MessagesDto>(key, (old) => upsertMessage(old, data.message));
  };
  const remove = (data: unknown) => {
    if (!hasMessageId(data)) return;
    queryClient.setQueryData<MessagesDto>(
      key,
      (old) => old && { messages: old.messages.filter((item) => item.id !== data.messageId) },
    );
  };

  useEventSource(
    enabled ? apiUrl(`/sse/topics/${topicId}`) : null,
    {
      'message.created': upsert,
      'message.updated': upsert,
      'message.deleted': remove,
      'topic.updated': refresh,
      'topic.deleted': refresh,
    },
    refresh,
  );
}
