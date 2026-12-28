import type { PublishWeightsInput, VotingWeightsDto } from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPut } from '@/lib/api';
import { ORGANISATIONS_KEY } from '@/lib/nationalOrganisations';

const KEY = ['voting-weights'];

export function useVotingWeights(eventId: string | null) {
  return useQuery({
    queryKey: [...KEY, eventId],
    queryFn: () => apiGet<VotingWeightsDto>(`/voting-weights/${eventId}`),
    enabled: eventId !== null,
  });
}

function useWeightsMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation<TResult, Error, TInput>({
    mutationFn,
    // Also after a refusal, because then somebody else probably changed the list or the rule.
    onSettled: () =>
      Promise.all(
        [KEY, ORGANISATIONS_KEY, ['configurations', 'public']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
}

export const usePublishWeights = (eventId: string) =>
  useWeightsMutation((input: PublishWeightsInput) =>
    apiPut<VotingWeightsDto>(`/voting-weights/${eventId}`, input),
  );

export const useWithdrawWeights = (eventId: string) =>
  useWeightsMutation(() => apiDelete<void>(`/voting-weights/${eventId}`));
