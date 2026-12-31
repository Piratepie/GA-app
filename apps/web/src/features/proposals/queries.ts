import type {
  DecideProposalInput,
  ProposalDto,
  ReviewProposalInput,
  SubmitProposalPayload,
  UpdateProposalPayload,
  VotingSessionType,
} from '@ga-app/shared';
import { skipToken, useQuery } from '@tanstack/react-query';
import { AFTER_REFUSAL_TOO, useChange } from '@/lib/useChange';
import { ballotAbout, titleOf, voteAbout } from './domain/proposal';
import { linkedGateway, proposalsGateway } from './gateway';

const KEY = ['proposals'];

/** The proposals of an event, or without one those of the current assembly. */
export function useProposals(eventId: string) {
  return useQuery({
    queryKey: [...KEY, 'list', eventId],
    queryFn: () => proposalsGateway.list(eventId),
  });
}

/** Without an id there is nothing to load. */
export function useProposal(id: string | null) {
  return useQuery({
    queryKey: [...KEY, 'one', id],
    queryFn: id === null ? skipToken : () => proposalsGateway.get(id),
  });
}

function useProposalChange<TInput, TOutput>(change: (input: TInput) => Promise<TOutput>) {
  return useChange([KEY], change, AFTER_REFUSAL_TOO);
}

export const useSubmitProposal = () =>
  useProposalChange((input: SubmitProposalPayload) => proposalsGateway.submit(input));

export const useUpdateProposal = (id: string) =>
  useProposalChange((input: UpdateProposalPayload) => proposalsGateway.update(id, input));

export const useWithdrawProposal = (id: string) =>
  useProposalChange(() => proposalsGateway.withdraw(id));

export const useDeleteProposal = (id: string) =>
  useProposalChange(() => proposalsGateway.delete(id));

export const useReviewProposal = (id: string) =>
  useProposalChange((input: ReviewProposalInput) => proposalsGateway.review(id, input));

export const useDecideProposal = (id: string) =>
  useProposalChange((input: DecideProposalInput) => proposalsGateway.decide(id, input));

export const useAddToAgenda = (proposal: ProposalDto) =>
  useProposalChange(() =>
    linkedGateway.addToAgenda(proposal.event.id, {
      title: titleOf(proposal),
      proposalId: proposal.id,
      votingSessionId: proposal.votingSession?.id ?? null,
    }),
  );

/** Prepares a vote with the right majority and quorum. The chair checks and starts it there. */
export const useCreateVote = (proposal: ProposalDto, options: string[]) =>
  useProposalChange(async (type: VotingSessionType) => {
    const vote = await linkedGateway.createVote(voteAbout(proposal, type));
    // Linked first: if the next step fails, the vote can still be found from the proposal.
    await proposalsGateway.decide(proposal.id, { votingSessionId: vote.id });
    await linkedGateway.setBallots(vote.id, ballotAbout(proposal, options));
    return vote;
  });
