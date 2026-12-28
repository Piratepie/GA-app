import type {
  CreateVotingSessionPayload,
  DecideProposalInput,
  ProposalDto,
  ProposalListDto,
  ReplaceBallotsInput,
  ReviewProposalInput,
  SaveAgendaItemInput,
  SubmitProposalPayload,
  UpdateProposalPayload,
  VotingSessionDto,
  VotingSessionType,
} from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';

const KEY = ['proposals'];

/** The proposals of an event, or without one those of the current assembly. */
export function useProposals(eventId: string) {
  return useQuery({
    queryKey: [...KEY, 'list', eventId],
    queryFn: () =>
      apiGet<ProposalListDto>(`/proposals${eventId ? `?${new URLSearchParams({ eventId })}` : ''}`),
  });
}

export function useProposal(id: string | null) {
  return useQuery({
    queryKey: [...KEY, 'one', id],
    queryFn: () => apiGet<ProposalDto>(`/proposals/${id}`),
    enabled: id !== null,
  });
}

function useProposalMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation<TResult, Error, TInput>({
    mutationFn,
    // Also after a refusal, because then somebody else was probably first.
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export const useSubmitProposal = () =>
  useProposalMutation((input: SubmitProposalPayload) => apiPost<ProposalDto>('/proposals', input));

export const useUpdateProposal = (id: string) =>
  useProposalMutation((input: UpdateProposalPayload) =>
    apiPut<ProposalDto>(`/proposals/${id}`, input),
  );

export const useWithdrawProposal = (id: string) =>
  useProposalMutation(() => apiPost<ProposalDto>(`/proposals/${id}/withdraw`));

export const useDeleteProposal = (id: string) =>
  useProposalMutation(() => apiDelete<void>(`/proposals/${id}`));

export const useReviewProposal = (id: string) =>
  useProposalMutation((input: ReviewProposalInput) =>
    apiPost<ProposalDto>(`/proposals/${id}/review`, input),
  );

export const useDecideProposal = (id: string) =>
  useProposalMutation((input: DecideProposalInput) =>
    apiPut<ProposalDto>(`/proposals/${id}/decision`, input),
  );

export const useAddToAgenda = (proposal: ProposalDto) =>
  useProposalMutation(() => {
    const item: Partial<SaveAgendaItemInput> = {
      title: titleOf(proposal),
      proposalId: proposal.id,
      votingSessionId: proposal.votingSession?.id ?? null,
    };
    return apiPost(`/agenda/${proposal.event.id}/items`, item);
  });

/** Prepares a vote with the right majority and quorum. The chair checks and starts it there. */
export const useCreateVote = (proposal: ProposalDto, options: string[]) =>
  useProposalMutation(async (type: VotingSessionType) => {
    const input: CreateVotingSessionPayload = {
      name: titleOf(proposal),
      type,
      isWeighted: true,
      eventId: proposal.event.id,
      quorumRule: proposal.quorumRule,
    };
    const session = await apiPost<VotingSessionDto>('/voting-sessions', input);
    // Linked first: if the next step fails, the vote can still be found from the proposal.
    await apiPut(`/proposals/${proposal.id}/decision`, { votingSessionId: session.id });
    const ballots: ReplaceBallotsInput = {
      ballots: [
        { text: titleOf(proposal), majorityType: proposal.majority.id, isApproval: true, options },
      ],
    };
    await apiPut(`/voting-sessions/${session.id}/ballots`, ballots);
    return session;
  });

const MAX_TITLE = 200;

export function titleOf(proposal: { reference: string | null; title: string }): string {
  return [proposal.reference, proposal.title].filter(Boolean).join(': ').slice(0, MAX_TITLE);
}
