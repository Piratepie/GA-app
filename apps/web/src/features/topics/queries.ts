import type {
  CreateTopicPayload,
  EditPostInput,
  PostDto,
  PostEventDto,
  PostPayload,
} from '@ga-app/shared';
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AFTER_REFUSAL_TOO, useChange } from '@/lib/useChange';
import { useEventSource } from '@/lib/useEventSource';
import { type SavedPost, withoutPost, withPost } from './domain/posts';
import type { TopicAction, TopicListFilter } from './domain/topic';
import {
  type DraftValue,
  draftsGateway,
  type PostStep,
  postsGateway,
  topicEventsUrl,
  topicsGateway,
} from './gateway';

const POLL_INTERVAL_MS = 30_000;

const topicKeys = {
  all: ['topics'] as const,
  lists: ['topics', 'list'] as const,
  topic: (id: string) => ['topics', 'detail', id] as const,
  posts: (id: string) => ['topics', 'detail', id, 'posts'] as const,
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

/** The same for several topics. What works is done, also when one of them is refused. */
export function useTopicsAction() {
  return useChange(
    [topicKeys.all],
    async ({ ids, action }: { ids: readonly string[]; action: TopicAction | 'delete' }) => {
      const results = await Promise.allSettled(
        ids.map((id) =>
          action === 'delete' ? topicsGateway.delete(id) : topicsGateway.run(id, action),
        ),
      );
      const refusal = results.find((result) => result.status === 'rejected');
      if (refusal) throw refusal.reason;
    },
    AFTER_REFUSAL_TOO,
  );
}

export function useDeleteTopic(id: string) {
  return useChange([topicKeys.lists], () => topicsGateway.delete(id));
}

export function useSetRelated(id: string) {
  return useChange([topicKeys.all], ({ otherId, linked }: { otherId: string; linked: boolean }) =>
    topicsGateway.setRelated(id, otherId, linked),
  );
}

// --- Posts -------------------------------------------------------------------------------------

/** Everything people wrote in a topic. */
export function usePosts(topicId: string) {
  return useQuery({
    queryKey: topicKeys.posts(topicId),
    queryFn: () => postsGateway.list(topicId),
    refetchInterval: POLL_INTERVAL_MS,
  });
}

/** The ids of the questions that `search` finds, or nothing without words to search for. */
export function useFoundQuestions(topicId: string, search: string) {
  return useQuery({
    enabled: search !== '',
    queryKey: [...topicKeys.posts(topicId), 'search', search],
    queryFn: () => postsGateway.list(topicId, search),
    select: ({ posts }): ReadonlySet<string> => new Set(posts.map(({ id }) => id)),
    placeholderData: (previous) => previous,
  });
}

/** Questions that look like `text`, which somebody is typing in this topic. */
export function useSimilarQuestions(topicId: string, text: string, enabled: boolean) {
  return useQuery({
    queryKey: [...topicKeys.all, 'similar', topicId, text],
    queryFn: () => postsGateway.similar(topicId, text),
    enabled,
    placeholderData: (previous) => previous,
    // Only a hint: a failure must not get in the way of asking.
    retry: false,
  });
}

/** Changes the list on the screen without asking the server for it again. */
function useUpdatePosts(topicId: string) {
  const queryClient = useQueryClient();
  return (update: (posts: PostDto[]) => PostDto[]) =>
    queryClient.setQueryData<{ posts: PostDto[] }>(
      topicKeys.posts(topicId),
      (old) => old && { posts: update(old.posts) },
    );
}

function usePostMutation<TInput>(topicId: string, mutationFn: (input: TInput) => Promise<PostDto>) {
  const updatePosts = useUpdatePosts(topicId);
  return useMutation<PostDto, Error, TInput>({
    mutationFn,
    onSuccess: (post) => {
      updatePosts((posts) => withPost(posts, post));
    },
  });
}

export function useCreatePost(topicId: string) {
  return usePostMutation(topicId, (input: PostPayload) => postsGateway.create(topicId, input));
}

export function useEditPost(topicId: string, id: string) {
  return usePostMutation(topicId, (input: EditPostInput) => postsGateway.edit(topicId, id, input));
}

/** Discusses, completes, or takes that back. */
export function usePostStep(topicId: string, id: string) {
  return usePostMutation(topicId, (step: PostStep) => postsGateway.run(topicId, id, step));
}

export function useMarkDuplicate(topicId: string, id: string) {
  return usePostMutation(topicId, (originalId: string) =>
    postsGateway.markDuplicate(topicId, id, originalId),
  );
}

export function useReaction(topicId: string, id: string) {
  return usePostMutation(topicId, (isOn: boolean) => postsGateway.react(topicId, id, isOn));
}

export function useReactors(topicId: string, id: string) {
  return useQuery({
    queryKey: [...topicKeys.topic(topicId), 'reactors', id],
    queryFn: () => postsGateway.reactors(topicId, id),
    staleTime: 0,
  });
}

export function useDeletePost(topicId: string, id: string) {
  const updatePosts = useUpdatePosts(topicId);
  return useMutation<unknown, Error, { ban: boolean }>({
    mutationFn: ({ ban }) =>
      ban ? postsGateway.deleteAndBan(topicId, id) : postsGateway.delete(topicId, id),
    onSuccess: () => {
      updatePosts((posts) => withoutPost(posts, id));
    },
  });
}

const isObject = (data: unknown): data is object => typeof data === 'object' && data !== null;
const hasPost = (data: unknown): data is { post: PostEventDto } => isObject(data) && 'post' in data;
const hasPostId = (data: unknown): data is { postId: string } => isObject(data) && 'postId' in data;

/** The page of a topic shows a part of the agenda. The server tells its topics when that changes. */
const AGENDA_KEY = ['agenda'];

/**
 * Keeps a topic current. Events carry the whole post, so hundreds of open phones do not all ask the
 * server for the list again after every question.
 */
export function useTopicUpdates(topicId: string): void {
  const queryClient = useQueryClient();
  const updatePosts = useUpdatePosts(topicId);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: topicKeys.topic(topicId) });
    void queryClient.invalidateQueries({ queryKey: AGENDA_KEY });
  };

  const save = (data: unknown) => {
    if (!hasPost(data)) return;
    const post: SavedPost = data.post;
    updatePosts((posts) => withPost(posts, post));
  };
  const remove = (data: unknown) => {
    if (hasPostId(data)) updatePosts((posts) => withoutPost(posts, data.postId));
  };

  useEventSource(
    topicEventsUrl(topicId),
    {
      'post.saved': save,
      'post.deleted': remove,
      'topic.updated': refresh,
      'topic.deleted': refresh,
    },
    refresh,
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
