import type { PickStartingOrganisationInput, StartingOrganisationDto } from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from '@/lib/api';
import { apiUrl } from '@/lib/basePath';
import { useEventSource } from '@/lib/useEventSource';

const keyOf = (eventId: string | null) => ['starting-organisation', eventId];

/** Who is asked first during an event. Follows a pick on another screen by itself. */
export function useStartingOrganisation(eventId: string | null) {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: keyOf(eventId) });
  useEventSource(
    eventId ? apiUrl(`/sse/starting-organisation/${eventId}`) : null,
    { 'startingOrganisation.picked': refresh },
    refresh,
  );
  return useQuery({
    queryKey: keyOf(eventId),
    queryFn: () => apiGet<StartingOrganisationDto>(`/starting-organisation/${eventId}`),
    enabled: eventId !== null,
  });
}

export function usePickStartingOrganisation(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation<StartingOrganisationDto, Error, PickStartingOrganisationInput>({
    mutationFn: (input) => apiPost(`/starting-organisation/${eventId}`, input),
    onSuccess: (data) => queryClient.setQueryData(keyOf(eventId), data),
    // Somebody else was first: show their pick.
    onError: () => queryClient.invalidateQueries({ queryKey: keyOf(eventId) }),
  });
}
