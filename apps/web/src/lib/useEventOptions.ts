import type { GaEventDto, GaEventsListDto } from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from './api';

export function useActiveEvents() {
  return useQuery({
    queryKey: ['events', 'active'],
    queryFn: () => apiGet<GaEventsListDto>('/events'),
  });
}

/** Active GA events, for filters and form selects. */
export function useEventOptions(): GaEventDto[] {
  return useActiveEvents().data?.events ?? [];
}
