import type {
  CommunicationDto,
  CommunicationsListDto,
  SaveCommunicationPayload,
} from '@ga-app/shared';
import { apiDelete, apiGet, apiPost, apiPut, withQuery } from '@/lib/api';

/** In the API and the database, an article is still called a communication. */
const NEWS = '/communications';

export const newsGateway = {
  list: (filter: Record<string, string>) => apiGet<CommunicationsListDto>(withQuery(NEWS, filter)),
  get: (id: string) => apiGet<CommunicationDto>(`${NEWS}/${id}`),
  save: (id: string | undefined, input: SaveCommunicationPayload) =>
    id ? apiPut<CommunicationDto>(`${NEWS}/${id}`, input) : apiPost<CommunicationDto>(NEWS, input),
  setArchived: (id: string, isArchived: boolean) =>
    apiPost<CommunicationDto>(`${NEWS}/${id}/${isArchived ? 'archive' : 'unarchive'}`),
  delete: (id: string) => apiDelete(`${NEWS}/${id}`),
};
