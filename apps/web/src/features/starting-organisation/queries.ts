import type { PickStartingOrganisationInput } from '@ga-app/shared';
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEventSource } from '@/lib/useEventSource';
import { pickEventsUrl, startingOrganisationGateway } from './gateway';

const keyOf = (eventId: string | null) => ['starting-organisation', eventId];

/** Who is asked first during an event. Follows a pick on another screen by itself. */
export function useStartingOrganisation(eventId: string | null) {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: keyOf(eventId) });
  useEventSource(
    eventId ? pickEventsUrl(eventId) : null,
    { 'startingOrganisation.picked': refresh },
    refresh,
  );
  return useQuery({
    queryKey: keyOf(eventId),
    queryFn: eventId === null ? skipToken : () => startingOrganisationGateway.get(eventId),
  });
}

export function usePickStartingOrganisation(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PickStartingOrganisationInput) =>
      startingOrganisationGateway.pick(eventId, input),
    onSuccess: (data) => queryClient.setQueryData(keyOf(eventId), data),
    // Somebody else was first: show their pick.
    onError: () => queryClient.invalidateQueries({ queryKey: keyOf(eventId) }),
  });
}
