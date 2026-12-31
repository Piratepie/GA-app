import { type DelegationDto, DelegationProblem, DelegationStatus } from '@ga-app/shared';

/** The status, but a registration that is not signed yet is not ready for a check. */
export const stateOf = ({ status, isToSign }: DelegationDto) => (isToSign ? 'toSign' : status);

export type StepState = 'done' | 'next' | 'later' | 'wrong';
export interface DelegationStep {
  id: 'voter' | 'accept' | 'sign' | 'check';
  state: StepState;
}

/** What has to happen before a vote counts, in order, and how far it is. */
export function stepsOf(delegation: DelegationDto): DelegationStep[] {
  const { problem, status, isToSign } = delegation;
  const isProxy = Boolean(delegation.proxyOrganisation ?? delegation.proxyPerson);
  const isDeclined = problem === DelegationProblem.PROXY_DECLINED;
  const isWaiting = problem === DelegationProblem.PROXY_NOT_ANSWERED;
  const isSigned = Boolean(delegation.document ?? delegation.signedAt);
  const checkState = (): StepState => {
    if (status === DelegationStatus.CONFIRMED) return 'done';
    if (status === DelegationStatus.RETURNED) return 'wrong';
    return isToSign ? 'later' : 'next';
  };
  return [
    { id: 'voter', state: problem && !isDeclined && !isWaiting ? 'wrong' : 'done' },
    ...(isProxy
      ? [
          {
            id: 'accept' as const,
            state: isDeclined
              ? ('wrong' as const)
              : isWaiting
                ? ('next' as const)
                : ('done' as const),
          },
        ]
      : []),
    // The team can confirm a registration on paper, which then has no letter here.
    ...(isSigned || isToSign
      ? [{ id: 'sign' as const, state: isSigned ? ('done' as const) : ('next' as const) }]
      : []),
    { id: 'check', state: checkState() },
  ];
}

export const holderOf = ({ proxyOrganisation, proxyPerson }: DelegationDto) =>
  proxyOrganisation?.name ?? proxyPerson?.name;

/** The organisations whose vote this one casts as well. */
export const heldBy = (delegations: readonly DelegationDto[], organisationId: string): string[] =>
  delegations
    .filter(({ proxyOrganisation }) => proxyOrganisation?.id === organisationId)
    .map(({ organisation }) => organisation.name);

interface Voter {
  votingDelegateId: string | null;
  proxyOrganisationId: string | null;
  proxyUserId: string | null;
}

export const isSameVoter = (one: Voter, other: Voter): boolean =>
  one.votingDelegateId === other.votingDelegateId &&
  one.proxyOrganisationId === other.proxyOrganisationId &&
  one.proxyUserId === other.proxyUserId;

/** The letter to sign: about the vote of one organisation, or an empty one. */
export function letterPath(eventId: string, organisationId = '', voter?: Voter): string {
  const about = {
    organisationId,
    proxyOrganisationId: voter?.proxyOrganisationId ?? '',
    voterId: voter?.votingDelegateId ?? voter?.proxyUserId ?? '',
  };
  const known = Object.entries(about).filter(([, id]) => id);
  return `/delegations/${eventId}/letter?${new URLSearchParams(known)}`;
}

export const formPath = (eventId: string, organisationId: string) =>
  `/voting/delegates/edit?${new URLSearchParams({ event: eventId, organisation: organisationId })}`;
