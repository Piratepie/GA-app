import type {
  CalendarEntryDto,
  CalendarItemsDto,
  CalendarLinkType,
  CalendarSubscriptionDto,
  CommunicationsListDto,
  GoogleCalendarDto,
  GoogleCalendarsDto,
  LabelGoogleCalendarInput,
  LinkGoogleCalendarInput,
  OpportunitiesListDto,
  ProposalListDto,
  SaveCalendarEntryPayload,
  TopicsListDto,
  VotingSessionSummaryDto,
} from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { periodOf } from './days';

const KEY = ['calendar'] as const;

export function useCalendar(firstDay: string, lastDay: string) {
  const query = new URLSearchParams(periodOf(firstDay, lastDay)).toString();
  return useQuery({
    queryKey: [...KEY, 'list', query],
    queryFn: () => apiGet<CalendarItemsDto>(`/calendar?${query}`),
    placeholderData: (previous) => previous,
  });
}

export function useLinkedDates(type: CalendarLinkType, id: string) {
  return useQuery({
    queryKey: [...KEY, 'linked', type, id],
    queryFn: () =>
      apiGet<CalendarItemsDto>(`/calendar/linked?${new URLSearchParams({ type, id })}`),
  });
}

export function useCalendarEntry(id: string) {
  return useQuery({
    queryKey: [...KEY, 'detail', id],
    queryFn: () => apiGet<CalendarEntryDto>(`/calendar/${id}`),
  });
}

export function useSaveCalendarEntry(id: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveCalendarEntryPayload) =>
      id
        ? apiPut<CalendarEntryDto>(`/calendar/${id}`, input)
        : apiPost<CalendarEntryDto>('/calendar', input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteCalendarEntry(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiDelete(`/calendar/${id}`),
    // Not the entry itself: it is gone, and the page that shows it is still open
    onSuccess: () =>
      Promise.all(
        ['list', 'linked'].map((part) =>
          queryClient.invalidateQueries({ queryKey: [...KEY, part] }),
        ),
      ),
  });
}

const GOOGLE = [...KEY, 'google'] as const;

export function useGoogleCalendars({ enabled = true } = {}) {
  return useQuery({
    queryKey: GOOGLE,
    queryFn: () => apiGet<GoogleCalendarsDto>('/calendar/google'),
    enabled,
  });
}

/** Links, refreshes or unlinks one. All of them change what is in the calendar. */
function useGoogleMutation<Input, Result>(mutationFn: (input: Input) => Promise<Result>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export const useLinkGoogleCalendar = () =>
  useGoogleMutation((input: LinkGoogleCalendarInput) =>
    apiPost<GoogleCalendarDto>('/calendar/google', input),
  );

export const useRefreshGoogleCalendar = () =>
  useGoogleMutation((id: string) =>
    apiPost<GoogleCalendarDto>(`/calendar/google/${id}/refresh`, {}),
  );

export const useLabelGoogleCalendar = () =>
  useGoogleMutation(({ id, ...input }: LabelGoogleCalendarInput & { id: string }) =>
    apiPut<GoogleCalendarDto>(`/calendar/google/${id}`, input),
  );

export const useUnlinkGoogleCalendar = () =>
  useGoogleMutation((id: string) => apiDelete(`/calendar/google/${id}`));

const SUBSCRIPTION = [...KEY, 'subscription'] as const;

export const useCalendarSubscription = () =>
  useQuery({
    queryKey: SUBSCRIPTION,
    queryFn: () => apiGet<CalendarSubscriptionDto>('/calendar/subscription'),
  });

export function useStartCalendarSubscription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost<CalendarSubscriptionDto>('/calendar/subscription', {}),
    onSuccess: (subscription) => queryClient.setQueryData(SUBSCRIPTION, subscription),
  });
}

export function useStopCalendarSubscription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiDelete('/calendar/subscription'),
    onSuccess: () => queryClient.setQueryData(SUBSCRIPTION, { address: null }),
  });
}

interface Option {
  id: string;
  name: string;
}

async function loadOptions(type: CalendarLinkType, eventId: string | null): Promise<Option[]> {
  switch (type) {
    case 'OPPORTUNITY':
      return (await apiGet<OpportunitiesListDto>('/opportunities?pageSize=100')).opportunities;
    case 'TOPIC':
      return (await apiGet<TopicsListDto>('/topics?pageSize=100')).topics;
    case 'COMMUNICATION':
      return (await apiGet<CommunicationsListDto>('/communications?pageSize=100')).communications;
    case 'VOTE':
      return (await apiGet<{ sessions: VotingSessionSummaryDto[] }>('/voting-sessions')).sessions;
    case 'PROPOSAL': {
      const query = eventId ? `?${new URLSearchParams({ eventId })}` : '';
      const { proposals } = await apiGet<ProposalListDto>(`/proposals${query}`);
      return proposals.map(({ id, title }) => ({ id, name: title }));
    }
  }
}

/** What an entry can be linked to. Proposals come from the chosen event, or else the next one. */
export function useLinkOptions(type: CalendarLinkType, eventId: string | null) {
  const event = type === 'PROPOSAL' ? eventId : null;
  return useQuery({
    queryKey: [...KEY, 'options', type, event],
    queryFn: () => loadOptions(type, event),
  });
}
