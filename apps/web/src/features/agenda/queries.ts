import {
  type AddAgendaItemInput,
  type AgendaAmendmentListDto,
  type AgendaDto,
  type AgendaImportPreviewDto,
  type AgendaItemContextDto,
  ProposalStatus,
  type SaveAgendaItemContextInput,
  type UpdateAgendaItemInput,
} from '@ga-app/shared';
import {
  type UseMutationResult,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEventSource } from '@/lib/useEventSource';
import { useNotifyError } from '@/lib/useNotifyError';
import {
  type AgendaChange,
  type AmendmentChange,
  agendaEventsUrl,
  agendaGateway,
  linkedGateway,
} from './gateway';

const KEY = ['agenda'];
/** What the voting feature puts in front of its keys. */
const VOTING_KEY = ['voting'];
/** Live updates do the work. This catches a chair who publishes the agenda of another event. */
const REFRESH_MS = 60_000;
/** Spreads the requests of a full room over half a second. */
const MAX_DELAY_MS = 500;

/**
 * The agenda of an event, or without one the agenda of the current assembly. Stays current by itself.
 * On the page of a topic the updates of the topic do that: a browser has only a few connections for
 * all tabs together, and without a free one nothing works any more.
 */
export function useAgenda(eventId: string, isOnTopic = false) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: [...KEY, eventId],
    queryFn: () => agendaGateway.get(eventId),
    refetchInterval: REFRESH_MS,
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: KEY });
  const refreshQuestions = () =>
    void queryClient.invalidateQueries({ queryKey: [...KEY, 'amendments'] });
  const refreshVotes = () => void queryClient.invalidateQueries({ queryKey: VOTING_KEY });
  const shownEventId = query.data?.event?.id;
  useEventSource(
    shownEventId && !isOnTopic ? agendaEventsUrl(shownEventId) : null,
    {
      'agenda.updated': () => setTimeout(refresh, Math.random() * MAX_DELAY_MS),
      'questions.updated': () => setTimeout(refreshQuestions, Math.random() * MAX_DELAY_MS),
      'voting.updated': () => setTimeout(refreshVotes, Math.random() * MAX_DELAY_MS),
    },
    () => {
      refresh();
      refreshVotes();
    },
  );
  return query;
}

export type { ItemPatch } from './gateway';
export type AgendaMutation = UseMutationResult<AgendaDto, Error, AgendaChange>;

/** Everything that is done with one tap. A refusal is shown, and the screen is then refreshed. */
export function useChangeAgenda(eventId: string): AgendaMutation {
  const queryClient = useQueryClient();
  const notifyError = useNotifyError();
  return useMutation<AgendaDto, Error, AgendaChange>({
    mutationFn: (change) => agendaGateway.change(eventId, change),
    onError: notifyError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useSaveAgendaItem(eventId: string, itemId: string | null) {
  const queryClient = useQueryClient();
  return useMutation<AgendaDto, Error, UpdateAgendaItemInput & AddAgendaItemInput>({
    mutationFn: ({ previous, afterItemId, ...input }) =>
      itemId
        ? agendaGateway.updateItem(itemId, { ...input, previous })
        : agendaGateway.addItem(eventId, { ...input, ...(afterItemId && { afterItemId }) }),
    // Also after a refusal, to show what somebody else changed.
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

/** The earlier agendas. A change of the agenda refreshes them too. */
export function useAgendaChanges(eventId: string, isNeeded = true) {
  return useQuery({
    queryKey: [...KEY, 'changes', eventId],
    queryFn: () => agendaGateway.changes(eventId),
    enabled: isNeeded,
  });
}

/** What a file would make of the agenda, without changing anything. */
export function usePreviewImport(eventId: string) {
  return useMutation<AgendaImportPreviewDto, Error, File>({
    mutationFn: (file) => agendaGateway.previewImport(eventId, file),
  });
}

export const agendaExportUrl = agendaGateway.exportUrl;

/** The procedural questions of the event, also those from its topics. Live updates refresh them. */
export function useAmendments(eventId: string, isNeeded = true) {
  return useQuery({
    queryKey: [...KEY, 'amendments', eventId],
    queryFn: () => agendaGateway.amendments(eventId),
    enabled: isNeeded,
  });
}

/** The dialog that uses it shows the error. */
export function useChangeAmendments(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation<AgendaAmendmentListDto, Error, AmendmentChange>({
    mutationFn: (change) => agendaGateway.changeAmendments(eventId, change),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

/** A question about an item with a topic goes there. The dialog shows the error. */
export function useAskInTopic() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ topicId, ...input }: { topicId: string; summary: string; text: string }) =>
      linkedGateway.askInTopic(topicId, input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

/** The explanation of an item. A change of the agenda refreshes it too. */
export function useItemContext(itemId: string) {
  return useQuery({
    queryKey: [...KEY, 'context', itemId],
    queryFn: () => agendaGateway.context(itemId),
  });
}

/** A fresh copy to edit. It does not change while somebody is writing. */
export function useItemContextToEdit(itemId: string) {
  return useQuery({
    queryKey: ['agenda-context-to-edit', itemId],
    queryFn: () => agendaGateway.context(itemId),
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function useSaveItemContext(itemId: string) {
  const queryClient = useQueryClient();
  return useMutation<AgendaItemContextDto, Error, SaveAgendaItemContextInput>({
    mutationFn: (input) => agendaGateway.saveContext(itemId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export interface LinkOption {
  id: string;
  name: string;
}

/** Proposals, topics and votes of the event that an item can point to. */
export function useLinkOptions(eventId: string) {
  const proposals = useQuery({
    queryKey: [...KEY, 'proposal-options', eventId],
    queryFn: () => linkedGateway.proposals(eventId),
  });
  const topics = useQuery({
    queryKey: [...KEY, 'topic-options', eventId],
    queryFn: () => linkedGateway.topics(eventId),
  });
  const votes = useVotesOf(eventId);
  const published =
    proposals.data?.proposals.filter((entry) => entry.status === ProposalStatus.PUBLISHED) ?? [];
  return {
    proposals: published.map(({ id, reference, title }) => ({
      id,
      name: `${reference}: ${title}`,
    })),
    topics: topics.data?.topics ?? [],
    votes: votes.data?.sessions ?? [],
  };
}

function useVotesOf(eventId: string) {
  return useQuery({
    queryKey: [...KEY, 'vote-options', eventId],
    queryFn: () => linkedGateway.votes(eventId),
  });
}
