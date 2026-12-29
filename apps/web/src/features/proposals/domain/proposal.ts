import type {
  CreateVotingSessionPayload,
  ProposalDto,
  ReplaceBallotsInput,
  VotingSessionType,
} from '@ga-app/shared';

const MAX_TITLE = 200;

export function titleOf(proposal: { reference: string | null; title: string }): string {
  return [proposal.reference, proposal.title].filter(Boolean).join(': ').slice(0, MAX_TITLE);
}

export const voteAbout = (
  proposal: ProposalDto,
  type: VotingSessionType,
): CreateVotingSessionPayload => ({
  name: titleOf(proposal),
  type,
  isWeighted: true,
  eventId: proposal.event.id,
  quorumRule: proposal.quorumRule,
});

export const ballotAbout = (proposal: ProposalDto, options: string[]): ReplaceBallotsInput => ({
  ballots: [
    { text: titleOf(proposal), majorityType: proposal.majority.id, isApproval: true, options },
  ],
});
