import type { PublishWeightsInput } from '@ga-app/shared';
import { skipToken, useQuery } from '@tanstack/react-query';
import { ORGANISATIONS_KEY } from '@/lib/nationalOrganisations';
import { AFTER_REFUSAL_TOO, useChange } from '@/lib/useChange';
import { weightsGateway } from './gateway';

const KEY = ['voting-weights'];
/** The weights follow from the list of organisations and from a rule in the settings. */
const CHANGES = [KEY, ORGANISATIONS_KEY, ['configurations', 'public']];

export function useVotingWeights(eventId: string | null) {
  return useQuery({
    queryKey: [...KEY, eventId],
    queryFn: eventId === null ? skipToken : () => weightsGateway.get(eventId),
  });
}

export const usePublishWeights = (eventId: string) =>
  useChange(
    CHANGES,
    (input: PublishWeightsInput) => weightsGateway.publish(eventId, input),
    AFTER_REFUSAL_TOO,
  );

export const useWithdrawWeights = (eventId: string) =>
  useChange(CHANGES, () => weightsGateway.withdraw(eventId), AFTER_REFUSAL_TOO);
