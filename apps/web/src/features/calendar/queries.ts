import { CalendarLinkType, type SaveCalendarEntryPayload } from '@ga-app/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useChange } from '@/lib/useChange';
import { periodOf } from './days';
import { calendarGateway, googleGateway, loadLinkOptions, subscriptionGateway } from './gateway';

const KEY = ['calendar'];

export function useCalendar(firstDay: string, lastDay: string) {
  const period = periodOf(firstDay, lastDay);
  return useQuery({
    queryKey: [...KEY, 'list', period],
    queryFn: () => calendarGateway.list(period),
    placeholderData: keepPreviousData,
  });
}

export function useLinkedDates(type: CalendarLinkType, id: string) {
  return useQuery({
    queryKey: [...KEY, 'linked', type, id],
    queryFn: () => calendarGateway.linkedTo(type, id),
  });
}

export function useCalendarEntry(id: string) {
  return useQuery({ queryKey: [...KEY, 'detail', id], queryFn: () => calendarGateway.get(id) });
}

export const useSaveCalendarEntry = (id: string | undefined) =>
  useChange([KEY], (input: SaveCalendarEntryPayload) => calendarGateway.save(id, input));

// Not the entry itself: it is gone, and the page that shows it is still open
export const useDeleteCalendarEntry = (id: string) =>
  useChange(
    [
      [...KEY, 'list'],
      [...KEY, 'linked'],
    ],
    () => calendarGateway.delete(id),
  );

// --- Google calendars that are shown here ------------------------------------------------------
// All changes also change what is in the calendar.

export function useGoogleCalendars({ enabled = true } = {}) {
  return useQuery({ queryKey: [...KEY, 'google'], queryFn: googleGateway.list, enabled });
}

export const useLinkGoogleCalendar = () => useChange([KEY], googleGateway.link);
export const useRefreshGoogleCalendar = () => useChange([KEY], googleGateway.refresh);
export const useLabelGoogleCalendar = () => useChange([KEY], googleGateway.label);
export const useUnlinkGoogleCalendar = () => useChange([KEY], googleGateway.unlink);

// --- Calendar apps that show these dates -------------------------------------------------------

const SUBSCRIPTION = [...KEY, 'subscription'];

export const useSubscription = () =>
  useQuery({ queryKey: SUBSCRIPTION, queryFn: subscriptionGateway.get });

export const useStartSubscription = () => useChange([SUBSCRIPTION], subscriptionGateway.start);
export const useStopSubscription = () => useChange([SUBSCRIPTION], subscriptionGateway.stop);

/** What an entry can be linked to. Proposals come from the chosen event, or else the next one. */
export function useLinkOptions(type: CalendarLinkType, eventId: string | null) {
  const event = type === CalendarLinkType.PROPOSAL ? eventId : null;
  return useQuery({
    queryKey: [...KEY, 'options', type, event],
    queryFn: () => loadLinkOptions(type, event),
  });
}
