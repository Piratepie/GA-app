import type { GaEventDto } from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from './api';

/** Active GA events, for filters and form selects. */
export function useEventOptions(): GaEventDto[] {
  const query = useQuery({
    queryKey: ['events', 'active'],
    queryFn: () => apiGet<{ events: GaEventDto[] }>('/events'),
  });
  return query.data?.events ?? [];
}
