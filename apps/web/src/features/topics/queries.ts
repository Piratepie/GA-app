import type {
  CreateLiveMessageInput,
  CreateTopicPayload,
  LiveMessageDto,
  LiveMessageEventDto,
  QuestionInput,
  ReportAnsweredInput,
} from '@ga-app/shared';
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useChange } from '@/lib/useChange';
import { useEventSource } from '@/lib/useEventSource';
import { upsertMessage } from './domain/messages';
import type { ReactionTarget } from './domain/reactions';
import type { TopicAction, TopicListFilter } from './domain/topic';
import {
  type DraftValue,
  draftsGateway,
  messagesGateway,
  type QuestionFilter,
  questionsGateway,
  type ReportDecision,
  reactionsGateway,
  topicEventsUrl,
  topicsGateway,
} from './gateway';

const POLL_INTERVAL_MS = 30_000;
/** Reports are not in the event stream, because everybody can listen to that. */
const REPORTS_INTERVAL_MS = 10_000;

const topicKeys = {
  all: ['topics'] as const,
  lists: ['topics', 'list'] as const,
  topic: (id: string) => ['topics', 'detail', id] as const,
  questions: (id: string) => ['topics', 'detail', id, 'questions'] as const,
  messages: (id: string) => ['topics', 'detail', id, 'messages'] as const,
  reports: (id: string) => ['topics', 'detail', id, 'reports'] as const,
};

// --- Topics ------------------------------------------------------------------------------------

export function useTopics(filter: TopicListFilter, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...topicKeys.lists, filter],
    queryFn: () => topicsGateway.list(filter),
    placeholderData: (previous) => previous,
  });
}

/** Without an id there is nothing to load. */
export function useTopic(id: string | null) {
  return useQuery({
    queryKey: topicKeys.topic(id ?? ''),
    queryFn: id === null ? skipToken : () => topicsGateway.get(id),
    // Server-Sent Events deliver changes at once; polling only covers a blocked stream.
    refetchInterval: POLL_INTERVAL_MS,
  });
}

export function useRelatedTopics(id: string) {
  return useQuery({
    queryKey: [...topicKeys.topic(id), 'related'],
    queryFn: () => topicsGateway.related(id),
  });
}

export function useQaOverview(filter: { eventId: string; archived: string }) {
  return useQuery({
    queryKey: [...topicKeys.all, 'overview', filter],
    queryFn: () => topicsGateway.overview(filter),
    placeholderData: (previous) => previous,
  });
}

export function useSaveTopic(id: string | undefined) {
  return useChange([topicKeys.all], (input: CreateTopicPayload) => topicsGateway.save(id, input));
}

export function useTopicAction(id: string) {
  return useChange([topicKeys.all], (action: TopicAction) => topicsGateway.run(id, action));
}

export function useDeleteTopic(id: string) {
  return useChange([topicKeys.lists], () => topicsGateway.delete(id));
}

export function useSetRelated(id: string) {
  return useChange([topicKeys.all], ({ otherId, linked }: { otherId: string; linked: boolean }) =>
    topicsGateway.setRelated(id, otherId, linked),
  );
}

// --- Questions and answers ---------------------------------------------------------------------

export function useQuestions(topicId: string, filter: QuestionFilter) {
  return useQuery({
    queryKey: [...topicKeys.questions(topicId), filter],
    queryFn: () => questionsGateway.list(topicId, filter),
    placeholderData: (previous) => previous,
  });
}

/** One question by itself, for links that point at it. */
export function useQuestion(topicId: string, id: string) {
  return useQuery({
    queryKey: [...topicKeys.questions(topicId), 'one', id],
    queryFn: () => questionsGateway.get(topicId, id),
  });
}

/** Written questions that look like `text`, which somebody is typing in this topic. */
export function useSimilarQuestions(topicId: string, text: string, enabled: boolean) {
  return useQuery({
    queryKey: [...topicKeys.all, 'similar', topicId, text],
    queryFn: () => questionsGateway.similar(topicId, text),
    enabled,
    placeholderData: (previous) => previous,
    // Only a hint: a failure must not get in the way of asking.
    retry: false,
  });
}

export function useSaveQuestion(topicId: string, id?: string) {
  return useChange([topicKeys.questions(topicId)], (input: QuestionInput) =>
    questionsGateway.save(topicId, id, input),
  );
}

export function useDeleteQuestion(topicId: string, id: string) {
  return useChange([topicKeys.questions(topicId)], () => questionsGateway.delete(topicId, id));
}

export function useSaveAnswer(topicId: string, questionId: string, id?: string) {
  return useChange([topicKeys.questions(topicId)], (text: string) =>
    questionsGateway.saveAnswer(topicId, questionId, id, text),
  );
}

export function useDeleteAnswer(topicId: string, questionId: string, id: string) {
  return useChange([topicKeys.questions(topicId)], () =>
    questionsGateway.deleteAnswer(topicId, questionId, id),
  );
}

/** Upvotes a question, or claps for an answer. */
export function useReaction(target: ReactionTarget) {
  return useChange([topicKeys.questions(target.topicId)], (active: boolean) =>
    active ? reactionsGateway.add(target) : reactionsGateway.remove(target),
  );
}

export function useReactors(target: ReactionTarget) {
  return useQuery({
    queryKey: [...topicKeys.topic(target.topicId), 'reactors', target],
    queryFn: () => reactionsGateway.people(target),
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
    topicEventsUrl(topicId),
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
    queryFn: () => draftsGateway.list(topicId),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function useSaveDraft(topicId: string) {
  return useChange(
    [draftsKey(topicId)],
    ({ id, value }: { id: string | undefined; value: DraftValue }) => draftsGateway.save(id, value),
  );
}

export function useDeleteDraft(topicId: string) {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: draftsGateway.delete,
    onSettled: () => queryClient.invalidateQueries({ queryKey: draftsKey(topicId) }),
  });
}

// --- Live messages -----------------------------------------------------------------------------

export function useMessages(topicId: string) {
  return useQuery({
    queryKey: topicKeys.messages(topicId),
    queryFn: () => messagesGateway.list(topicId),
    refetchInterval: POLL_INTERVAL_MS,
  });
}

/** Changes the list on the screen without asking the server for it again. */
function useUpdateMessages(topicId: string) {
  const queryClient = useQueryClient();
  return (update: (messages: LiveMessageDto[]) => LiveMessageDto[]) =>
    queryClient.setQueryData<{ messages: LiveMessageDto[] }>(
      topicKeys.messages(topicId),
      (old) => old && { messages: update(old.messages) },
    );
}

function useMessageMutation<TInput>(
  topicId: string,
  mutationFn: (input: TInput) => Promise<LiveMessageDto>,
) {
  const updateMessages = useUpdateMessages(topicId);
  return useMutation<LiveMessageDto, Error, TInput>({
    mutationFn,
    onSuccess: (message) => {
      updateMessages((messages) => upsertMessage(messages, message));
    },
  });
}

export function usePostMessage(topicId: string) {
  return useMessageMutation(topicId, (input: CreateLiveMessageInput) =>
    messagesGateway.post(topicId, input),
  );
}

export function useCompleteMessage(topicId: string, id: string) {
  return useMessageMutation(topicId, (completed: boolean) =>
    messagesGateway.setCompleted(topicId, id, completed),
  );
}

export function useUpvoteMessage(topicId: string, message: LiveMessageDto) {
  return useMessageMutation(topicId, async (upvoted: boolean) => {
    const target = { topicId, type: 'message', id: message.id } as const;
    if (upvoted) return reactionsGateway.add<LiveMessageDto>(target);
    await reactionsGateway.remove(target);
    // The new count arrives over the event stream; this only makes the button respond at once.
    return {
      ...message,
      hasUpvoted: false,
      numOfUpvotes: Math.max(0, message.numOfUpvotes - 1),
    };
  });
}

export function useDeleteMessage(topicId: string, id: string) {
  const updateMessages = useUpdateMessages(topicId);
  return useMutation<unknown, Error, { ban: boolean }>({
    mutationFn: ({ ban }) =>
      ban ? messagesGateway.deleteAndBan(topicId, id) : messagesGateway.delete(topicId, id),
    onSuccess: () => {
      updateMessages((messages) => messages.filter((item) => item.id !== id));
    },
  });
}

export function useReportAnswered(topicId: string, id: string) {
  return useMessageMutation(topicId, (input: ReportAnsweredInput) =>
    messagesGateway.report(topicId, id, input),
  );
}

/** What moderators still have to look at. */
export function useReports(topicId: string) {
  return useQuery({
    queryKey: topicKeys.reports(topicId),
    queryFn: () => messagesGateway.reports(topicId),
    refetchInterval: REPORTS_INTERVAL_MS,
  });
}

export function useDecideReports(topicId: string) {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, ReportDecision>({
    mutationFn: (decision) => messagesGateway.decideReports(topicId, decision),
    // Also after a failure: somebody else in the team may have decided already.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: topicKeys.reports(topicId) }),
        queryClient.invalidateQueries({ queryKey: topicKeys.messages(topicId) }),
      ]),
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
export function useLiveTopicUpdates(topicId: string): void {
  const queryClient = useQueryClient();
  const updateMessages = useUpdateMessages(topicId);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: topicKeys.topic(topicId) });

  const upsert = (data: unknown) => {
    if (hasMessage(data)) updateMessages((messages) => upsertMessage(messages, data.message));
  };
  const remove = (data: unknown) => {
    if (!hasMessageId(data)) return;
    updateMessages((messages) => messages.filter((item) => item.id !== data.messageId));
  };

  useEventSource(
    topicEventsUrl(topicId),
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
