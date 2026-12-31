import type { DelegationProblem, ProxyAnswer } from '../schemas/delegations.js';

/** Who casts the vote of one organisation: one of the three is filled in. */
export interface VoterChoice {
  organisationId: string;
  votingDelegateId: string | null;
  proxyOrganisationId: string | null;
  proxyUserId: string | null;
}

export type FoundVoter = { userId: string } | { problem: DelegationProblem };

/** Who casts the vote. A proxy only counts after its holder accepted it. */
export function findVoter(
  choice: VoterChoice & { proxyAnswer: ProxyAnswer | null },
  all: readonly VoterChoice[],
): FoundVoter {
  if ((choice.proxyOrganisationId || choice.proxyUserId) && choice.proxyAnswer !== 'ACCEPTED') {
    return { problem: choice.proxyAnswer ? 'PROXY_DECLINED' : 'PROXY_NOT_ANSWERED' };
  }
  return findChosenVoter(choice, all);
}

/** A proxy to another organisation is cast by its Voting Delegate. It cannot be passed on. */
function findChosenVoter(choice: VoterChoice, all: readonly VoterChoice[]): FoundVoter {
  if (choice.proxyOrganisationId) {
    const holder = all.find((entry) => entry.organisationId === choice.proxyOrganisationId);
    if (!holder) return { problem: 'HOLDER_NOT_REGISTERED' };
    if (holder.proxyOrganisationId || holder.proxyUserId) return { problem: 'HOLDER_GAVE_PROXY' };
    return toVoter(holder.votingDelegateId);
  }
  return toVoter(choice.votingDelegateId ?? choice.proxyUserId);
}

const toVoter = (userId: string | null): FoundVoter =>
  userId ? { userId } : { problem: 'NO_VOTER' };
