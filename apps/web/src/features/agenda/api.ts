import type {
  AddAgendaItemInput,
  AgendaAmendmentListDto,
  AgendaChangesDto,
  AgendaDto,
  AgendaItemContextDto,
  AnswerAgendaAmendmentInput,
  CoverQuestionInput,
  CreateVotingSessionPayload,
  MotionDto,
  ProposalListDto,
  ProposeAgendaAmendmentInput,
  ProposeMotionPayload,
  PublishAgendaInput,
  RejectQuestionInput,
  ReplaceBallotsInput,
  RequestFloorPayload,
  SaveAgendaItemContextInput,
  UpdateAgendaInput,
  UpdateMotionInput,
  VotingSessionDto,
  VotingSessionSummaryDto,
} from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { apiUrl } from '@/lib/basePath';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventSource } from '@/lib/useEventSource';

const KEY = ['agenda'];
/** What the voting feature puts in front of its keys. */
const VOTING_KEY = ['voting'];
/** Live updates do the work. This catches a chair who publishes the agenda of another event. */
const REFRESH_MS = 60_000;
/** Spreads the requests of a full room over half a second. */
const MAX_DELAY_MS = 500;

/** The agenda of an event, or without one the agenda of the current assembly. Stays current by itself. */
export function useAgenda(eventId: string) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: [...KEY, eventId],
    queryFn: () =>
      apiGet<AgendaDto>(`/agenda${eventId ? `?${new URLSearchParams({ eventId })}` : ''}`),
    refetchInterval: REFRESH_MS,
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: KEY });
  const refreshVotes = () => void queryClient.invalidateQueries({ queryKey: VOTING_KEY });
  const shownEventId = query.data?.event?.id;
  useEventSource(
    shownEventId ? apiUrl(`/sse/agenda/${shownEventId}`) : null,
    {
      'agenda.updated': () => setTimeout(refresh, Math.random() * MAX_DELAY_MS),
      'voting.updated': () => setTimeout(refreshVotes, Math.random() * MAX_DELAY_MS),
    },
    () => {
      refresh();
      refreshVotes();
    },
  );
  return query;
}

type AgendaChange =
  | { action: 'settings'; input: UpdateAgendaInput }
  | { action: 'publish'; input: PublishAgendaInput }
  | { action: 'current'; itemId: string | null }
  | { action: 'order'; itemIds: string[] }
  | { action: 'deleteItem'; id: string }
  | { action: 'requestFloor'; input: RequestFloorPayload }
  | { action: 'removeSpeaker'; id: string }
  | { action: 'coverQuestion'; id: string; input: CoverQuestionInput }
  | { action: 'rejectQuestion'; id: string; input: RejectQuestionInput }
  | { action: 'giveFloor'; id: string }
  | { action: 'endSpeech' }
  | { action: 'propose'; input: ProposeMotionPayload }
  | { action: 'withdrawMotion'; id: string }
  | { action: 'object'; id: string; isObjecting: boolean }
  | { action: 'updateMotion'; id: string; input: UpdateMotionInput };

function send(eventId: string, change: AgendaChange): Promise<AgendaDto> {
  const base = `/agenda/${eventId}`;
  switch (change.action) {
    case 'settings':
      return apiPut(base, change.input);
    case 'publish':
      return apiPost(`${base}/publications`, change.input);
    case 'current':
      return apiPut(`${base}/current`, { itemId: change.itemId });
    case 'order':
      return apiPut(`${base}/order`, { itemIds: change.itemIds });
    case 'deleteItem':
      return apiDelete(`/agenda/items/${change.id}`);
    case 'requestFloor':
      return apiPost(`${base}/speakers`, change.input);
    case 'removeSpeaker':
      return apiDelete(`${base}/speakers/${change.id}`);
    case 'coverQuestion':
      return apiPost(`${base}/speakers/${change.id}/covered`, change.input);
    case 'rejectQuestion':
      return apiPost(`${base}/speakers/${change.id}/reject`, change.input);
    case 'giveFloor':
      return apiPost(`${base}/speakers/${change.id}/call`);
    case 'endSpeech':
      return apiPost(`${base}/speakers/finish`);
    case 'propose':
      return apiPost(`${base}/motions`, change.input);
    case 'withdrawMotion':
      return apiDelete(`${base}/motions/${change.id}`);
    case 'object': {
      const path = `${base}/motions/${change.id}/objection`;
      return change.isObjecting ? apiPut(path, {}) : apiDelete(path);
    }
    case 'updateMotion':
      return apiPut(`${base}/motions/${change.id}`, change.input);
  }
}

/** Everything that is done with one tap. A refusal is shown, and the screen is then refreshed. */
export function useChangeAgenda(eventId: string) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  return useMutation<AgendaDto, Error, AgendaChange>({
    mutationFn: (change) => send(eventId, change),
    onError: (err) => notify(errorMessage(err), 'error'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useSaveAgendaItem(eventId: string, itemId: string | null) {
  const queryClient = useQueryClient();
  return useMutation<AgendaDto, Error, AddAgendaItemInput>({
    mutationFn: (input) =>
      itemId
        ? apiPut(`/agenda/items/${itemId}`, input)
        : apiPost(`/agenda/${eventId}/items`, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

/** The earlier agendas. A change of the agenda refreshes them too. */
export function useAgendaChanges(eventId: string) {
  return useQuery({
    queryKey: [...KEY, 'changes', eventId],
    queryFn: () => apiGet<AgendaChangesDto>(`/agenda/${eventId}/changes`),
  });
}

/** What people want to change about the provisional agenda. A change of the agenda refreshes it. */
export function useAmendments(eventId: string) {
  return useQuery({
    queryKey: [...KEY, 'amendments', eventId],
    queryFn: () => apiGet<AgendaAmendmentListDto>(`/agenda/${eventId}/amendments`),
  });
}

type AmendmentChange =
  | { action: 'propose'; input: ProposeAgendaAmendmentInput }
  | { action: 'answer'; id: string; input: AnswerAgendaAmendmentInput }
  | { action: 'withdraw'; id: string };

/** The dialog that uses it shows the error. */
export function useChangeAmendments(eventId: string) {
  const queryClient = useQueryClient();
  const path = `/agenda/${eventId}/amendments`;
  return useMutation<AgendaAmendmentListDto, Error, AmendmentChange>({
    mutationFn: (change) => {
      switch (change.action) {
        case 'propose':
          return apiPost(path, change.input);
        case 'answer':
          return apiPut(`${path}/${change.id}`, change.input);
        case 'withdraw':
          return apiDelete(`${path}/${change.id}`);
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

const contextPath = (itemId: string) => `/agenda/items/${itemId}/context`;

/** The explanation of an item. A change of the agenda refreshes it too. */
export function useItemContext(itemId: string) {
  return useQuery({
    queryKey: [...KEY, 'context', itemId],
    queryFn: () => apiGet<AgendaItemContextDto>(contextPath(itemId)),
  });
}

/** A fresh copy to edit. It does not change while somebody is writing. */
export function useItemContextToEdit(itemId: string) {
  return useQuery({
    queryKey: ['agenda-context-to-edit', itemId],
    queryFn: () => apiGet<AgendaItemContextDto>(contextPath(itemId)),
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function useSaveItemContext(itemId: string) {
  const queryClient = useQueryClient();
  return useMutation<AgendaItemContextDto, Error, SaveAgendaItemContextInput>({
    mutationFn: (input) => apiPut(contextPath(itemId), input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export interface LinkOption {
  id: string;
  name: string;
}

/** Proposals, topics and votes of the event that an item can point to. */
export function useLinkOptions(eventId: string) {
  const search = new URLSearchParams({ eventId });
  const proposals = useQuery({
    queryKey: [...KEY, 'proposal-options', eventId],
    queryFn: () => apiGet<ProposalListDto>(`/proposals?${search}`),
  });
  const topics = useQuery({
    queryKey: [...KEY, 'topic-options', eventId],
    queryFn: () => apiGet<{ topics: LinkOption[] }>(`/topics?${search}&pageSize=100`),
  });
  const votes = useQuery({
    queryKey: [...KEY, 'vote-options', eventId],
    queryFn: () => apiGet<{ sessions: VotingSessionSummaryDto[] }>(`/voting-sessions?${search}`),
  });
  const published = proposals.data?.proposals.filter((entry) => entry.status === 'PUBLISHED') ?? [];
  return {
    proposals: published.map(({ id, reference, title }) => ({
      id,
      name: `${reference}: ${title}`,
    })),
    topics: topics.data?.topics ?? [],
    votes: votes.data?.sessions ?? [],
  };
}

/** Votes and roll calls whose voters can be used again, the newest first. */
export function useVotesOfEvent(eventId: string): VotingSessionSummaryDto[] {
  const votes = useQuery({
    queryKey: [...KEY, 'vote-options', eventId],
    queryFn: () =>
      apiGet<{ sessions: VotingSessionSummaryDto[] }>(
        `/voting-sessions?${new URLSearchParams({ eventId })}`,
      ),
  });
  return (votes.data?.sessions ?? [])
    .filter((session) => session.canManage)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Statutes 38.6: a vote on a person is secret, a procedural vote is public. */
export function useCreateMotionVote(eventId: string, motion: MotionDto) {
  const queryClient = useQueryClient();
  return useMutation<
    VotingSessionDto,
    Error,
    { name: string; question: string; options: string[]; sourceId: string | null }
  >({
    mutationFn: async ({ name, question, options, sourceId }) => {
      const input: CreateVotingSessionPayload = {
        name,
        type: motion.kind === 'EXCLUDE' ? 'FORM_SECRET' : 'FORM_PUBLIC',
        isWeighted: true,
        eventId,
        publishedSince: 'now',
      };
      const session = await apiPost<VotingSessionDto>('/voting-sessions', input);
      // Linked first: if the next step fails, the vote can still be found from the agenda.
      const link: UpdateMotionInput = { status: 'VOTING', votingSessionId: session.id };
      await apiPut(`/agenda/${eventId}/motions/${motion.id}`, link);
      const ballots: ReplaceBallotsInput = {
        ballots: [{ text: question, majorityType: motion.majority.id, isApproval: true, options }],
      };
      await apiPut(`/voting-sessions/${session.id}/ballots`, ballots);
      if (sourceId) {
        await apiPost(`/voting-sessions/${session.id}/voters/import-from-session`, {
          sourceSessionId: sourceId,
        });
      }
      return session;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
