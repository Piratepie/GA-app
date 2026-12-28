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

/**
 * The organisations whose proxy is one too many for its holder (Statutes 38.4). Proxies for an
 * organisation and for its Voting Delegate in person count together, because one person casts them.
 * A proxy that its holder has not accepted yet counts too, so that it stays free for them.
 */
export function proxiesOverLimit(all: readonly VoterChoice[], max: number): string[] {
  const byHolder = Map.groupBy(
    all.filter((choice) => choice.proxyOrganisationId || choice.proxyUserId),
    (choice) => {
      const voter = findChosenVoter(choice, all);
      return 'userId' in voter ? `user:${voter.userId}` : `no:${choice.proxyOrganisationId}`;
    },
  );
  return [...byHolder.values()]
    .filter((choices) => choices.length > max)
    .flatMap((choices) => choices.map((choice) => choice.organisationId));
}
