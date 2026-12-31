import {
  type AddAgendaItemInput,
  type AgendaAmendmentListDto,
  type AgendaDto,
  type AgendaItemContextDto,
  type MotionDto,
  ProposalStatus,
  type SaveAgendaItemContextInput,
  type VotingSessionDto,
  type VotingSessionSummaryDto,
} from '@ga-app/shared';
import {
  type UseMutationResult,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEventSource } from '@/lib/useEventSource';
import { useNotifyError } from '@/lib/useNotifyError';
import { motionVote, reusableVotes } from './domain/votes';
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

/** The agenda of an event, or without one the agenda of the current assembly. Stays current by itself. */
export function useAgenda(eventId: string) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: [...KEY, eventId],
    queryFn: () => agendaGateway.get(eventId),
    refetchInterval: REFRESH_MS,
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: KEY });
  const refreshVotes = () => void queryClient.invalidateQueries({ queryKey: VOTING_KEY });
  const shownEventId = query.data?.event?.id;
  useEventSource(
    shownEventId ? agendaEventsUrl(shownEventId) : null,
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
  return useMutation<AgendaDto, Error, AddAgendaItemInput>({
    mutationFn: (input) => agendaGateway.saveItem(eventId, itemId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

/** The earlier agendas. A change of the agenda refreshes them too. */
export function useAgendaChanges(eventId: string) {
  return useQuery({
    queryKey: [...KEY, 'changes', eventId],
    queryFn: () => agendaGateway.changes(eventId),
  });
}

/** What people want to change about the provisional agenda. A change of the agenda refreshes it. */
export function useAmendments(eventId: string) {
  return useQuery({
    queryKey: [...KEY, 'amendments', eventId],
    queryFn: () => agendaGateway.amendments(eventId),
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

export function useReusableVotes(eventId: string): VotingSessionSummaryDto[] {
  return reusableVotes(useVotesOf(eventId).data?.sessions ?? []);
}

/** A vote about a procedural proposal, with its question and the voters of an earlier vote. */
export function useCreateMotionVote(eventId: string, motion: MotionDto) {
  const queryClient = useQueryClient();
  return useMutation<
    VotingSessionDto,
    Error,
    { name: string; question: string; options: string[]; sourceId: string | null }
  >({
    mutationFn: async ({ name, question, options, sourceId }) => {
      const vote = await linkedGateway.createVote(motionVote(motion, eventId, name));
      // Linked first: if the next step fails, the vote can still be found from the agenda.
      await agendaGateway.change(eventId, {
        action: 'updateMotion',
        id: motion.id,
        input: { status: 'VOTING', votingSessionId: vote.id },
      });
      await linkedGateway.setBallots(vote.id, {
        ballots: [{ text: question, majorityType: motion.majority.id, isApproval: true, options }],
      });
      if (sourceId) await linkedGateway.copyVoters(vote.id, sourceId);
      return vote;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
