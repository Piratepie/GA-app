import type {
  DelegationDto,
  DelegationListDto,
  ReviewDelegationInput,
  SaveDelegationPayload,
} from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';

const KEY = ['delegations'];

/** The registrations for an event, or without one those for the current assembly. */
export function useDelegations(eventId: string) {
  return useQuery({
    queryKey: [...KEY, eventId],
    queryFn: () =>
      apiGet<DelegationListDto>(
        `/delegations${eventId ? `?${new URLSearchParams({ eventId })}` : ''}`,
      ),
  });
}

function useDelegationMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation<TResult, Error, TInput>({
    mutationFn,
    // Also after a refusal, because then somebody else was probably first.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: KEY }),
        // The voter lists compare themselves with the registrations.
        queryClient.invalidateQueries({ queryKey: ['voting'] }),
      ]),
  });
}

export const useSaveDelegation = (eventId: string, organisationId: string) =>
  useDelegationMutation((input: SaveDelegationPayload) =>
    apiPut<DelegationDto>(`/delegations/${eventId}/${organisationId}`, input),
  );

export const useReviewDelegation = (id: string) =>
  useDelegationMutation((input: ReviewDelegationInput) =>
    apiPost<DelegationDto>(`/delegations/${id}/review`, input),
  );

export const useDeleteDelegation = (id: string) =>
  useDelegationMutation(() => apiDelete<void>(`/delegations/${id}`));

export const formPath = (eventId: string, organisationId: string) =>
  `/voting/delegates/edit?${new URLSearchParams({ event: eventId, organisation: organisationId })}`;
