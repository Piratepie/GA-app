import { currentEvent } from './currentEvent';
import { useActiveEvents } from './useEventOptions';

/** The assembly that a list shows at first. `event` stays empty when there are no events. */
export function useCurrentEvent() {
  const { data, isLoading, error } = useActiveEvents();
  return { event: currentEvent(data?.events ?? [], new Date()), isLoading, error };
}
