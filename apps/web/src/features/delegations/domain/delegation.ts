import type { DelegationDto } from '@ga-app/shared';

/** The status, but a registration that is not signed yet is not ready for a check. */
export const stateOf = ({ status, isToSign }: DelegationDto) => (isToSign ? 'toSign' : status);

export const formPath = (eventId: string, organisationId: string) =>
  `/voting/delegates/edit?${new URLSearchParams({ event: eventId, organisation: organisationId })}`;
