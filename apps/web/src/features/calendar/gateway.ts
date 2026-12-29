import {
  type CalendarEntryDto,
  type CalendarItemsDto,
  CalendarLinkType,
  type CalendarSubscriptionDto,
  type CommunicationsListDto,
  type GoogleCalendarDto,
  type GoogleCalendarsDto,
  type LabelGoogleCalendarInput,
  type LinkGoogleCalendarInput,
  type OpportunitiesListDto,
  type ProposalListDto,
  type SaveCalendarEntryPayload,
  type TopicsListDto,
  type VotingSessionSummaryDto,
} from '@ga-app/shared';
import { apiDelete, apiGet, apiPost, apiPut, withQuery } from '@/lib/api';

const CALENDAR = '/calendar';

export const calendarGateway = {
  list: (period: { from: string; to: string }) =>
    apiGet<CalendarItemsDto>(withQuery(CALENDAR, period)),
  linkedTo: (type: CalendarLinkType, id: string) =>
    apiGet<CalendarItemsDto>(withQuery(`${CALENDAR}/linked`, { type, id })),
  get: (id: string) => apiGet<CalendarEntryDto>(`${CALENDAR}/${id}`),
  save: (id: string | undefined, input: SaveCalendarEntryPayload) =>
    id
      ? apiPut<CalendarEntryDto>(`${CALENDAR}/${id}`, input)
      : apiPost<CalendarEntryDto>(CALENDAR, input),
  delete: (id: string) => apiDelete(`${CALENDAR}/${id}`),
};

const GOOGLE = `${CALENDAR}/google`;

/** Google calendars of which the dates are shown in the app. */
export const googleGateway = {
  list: () => apiGet<GoogleCalendarsDto>(GOOGLE),
  link: (input: LinkGoogleCalendarInput) => apiPost<GoogleCalendarDto>(GOOGLE, input),
  refresh: (id: string) => apiPost<GoogleCalendarDto>(`${GOOGLE}/${id}/refresh`, {}),
  label: ({ id, ...input }: LabelGoogleCalendarInput & { id: string }) =>
    apiPut<GoogleCalendarDto>(`${GOOGLE}/${id}`, input),
  unlink: (id: string) => apiDelete(`${GOOGLE}/${id}`),
};

const SUBSCRIPTION = `${CALENDAR}/subscription`;

/** The personal address with which calendar apps show the dates of the app. */
export const subscriptionGateway = {
  get: () => apiGet<CalendarSubscriptionDto>(SUBSCRIPTION),
  start: () => apiPost<CalendarSubscriptionDto>(SUBSCRIPTION, {}),
  stop: () => apiDelete(SUBSCRIPTION),
};

interface LinkOption {
  id: string;
  name: string;
}

const ALL = { pageSize: '100' };

/** What an entry can be linked to. Only proposals look at the event. */
export async function loadLinkOptions(
  type: CalendarLinkType,
  eventId: string | null,
): Promise<LinkOption[]> {
  switch (type) {
    case CalendarLinkType.OPPORTUNITY:
      return (await apiGet<OpportunitiesListDto>(withQuery('/opportunities', ALL))).opportunities;
    case CalendarLinkType.TOPIC:
      return (await apiGet<TopicsListDto>(withQuery('/topics', ALL))).topics;
    case CalendarLinkType.COMMUNICATION:
      return (await apiGet<CommunicationsListDto>(withQuery('/communications', ALL)))
        .communications;
    case CalendarLinkType.VOTE:
      return (await apiGet<{ sessions: VotingSessionSummaryDto[] }>('/voting-sessions')).sessions;
    case CalendarLinkType.PROPOSAL: {
      const { proposals } = await apiGet<ProposalListDto>(withQuery('/proposals', { eventId }));
      return proposals.map(({ id, title }) => ({ id, name: title }));
    }
  }
}
