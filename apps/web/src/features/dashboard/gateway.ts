import type { SaveUsefulLinkInput, UsefulLinkDto } from '@ga-app/shared';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';

type LinksDto = { links: UsefulLinkDto[] };

const LINKS = '/useful-links';

export const linksGateway = {
  list: () => apiGet<LinksDto>(LINKS),
  save: (id: string | undefined, input: SaveUsefulLinkInput) =>
    id ? apiPut<UsefulLinkDto>(`${LINKS}/${id}`, input) : apiPost<UsefulLinkDto>(LINKS, input),
  delete: (id: string) => apiDelete(`${LINKS}/${id}`),
  swap: (id: string, otherLinkId: string) =>
    apiPost<LinksDto>(`${LINKS}/${id}/swap-sort`, { otherLinkId }),
};
