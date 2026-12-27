import type { ProposalOutcome } from '../schemas/proposals.js';
import type { BallotResultDto } from '../schemas/voting.js';

/**
 * What the assembly decided on a yes or no question. Null for any other question, and as long as
 * neither option has the majority it needs. Check the quorum first: this does not.
 */
export function approvalOutcome({
  isApproval,
  winnerOptionId,
  options,
}: Pick<BallotResultDto, 'isApproval' | 'winnerOptionId'> & {
  options: readonly { optionId: string }[];
}): ProposalOutcome | null {
  if (!isApproval || winnerOptionId === null) return null;
  return options[0]?.optionId === winnerOptionId ? 'ADOPTED' : 'REJECTED';
}
