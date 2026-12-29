import type { PickStartingOrganisationInput, StartingOrganisationDto } from '@ga-app/shared';
import { apiGet, apiPost } from '@/lib/api';
import { apiUrl } from '@/lib/basePath';

const ofEvent = (eventId: string) => `/starting-organisation/${eventId}`;

/** The address of the stream that tells when somebody picks. */
export const pickEventsUrl = (eventId: string) => apiUrl(`/sse${ofEvent(eventId)}`);

export const startingOrganisationGateway = {
  get: (eventId: string) => apiGet<StartingOrganisationDto>(ofEvent(eventId)),
  pick: (eventId: string, input: PickStartingOrganisationInput) =>
    apiPost<StartingOrganisationDto>(ofEvent(eventId), input),
};
