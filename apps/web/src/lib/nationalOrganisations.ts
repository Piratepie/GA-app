import type { NationalOrganisationListDto } from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from './api';

export const ORGANISATIONS_KEY = ['national-organisations'];

/** The members of the association, by name. */
export function useNationalOrganisations() {
  return useQuery({
    queryKey: ORGANISATIONS_KEY,
    queryFn: () => apiGet<NationalOrganisationListDto>('/national-organisations'),
  });
}
