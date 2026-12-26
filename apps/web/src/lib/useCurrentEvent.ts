import { useActiveEvents } from './useEventOptions';

/** The assembly that a page shows at first. `event` stays empty when there are no events. */
export function useCurrentEvent() {
  const { data, isLoading, error } = useActiveEvents();
  const event = data?.events.find(({ id }) => id === data.currentEventId);
  return { event, isLoading, error };
}
