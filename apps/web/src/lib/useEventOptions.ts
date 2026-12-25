import type { GaEventDto } from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from './api';

export function useActiveEvents() {
  return useQuery({
    queryKey: ['events', 'active'],
    queryFn: () => apiGet<{ events: GaEventDto[] }>('/events'),
  });
}

/** Active GA events, for filters and form selects. */
export function useEventOptions(): GaEventDto[] {
  return useActiveEvents().data?.events ?? [];
}
