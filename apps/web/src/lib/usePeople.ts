import type { UserSummaryDto } from '@ga-app/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiGet } from './api';

/** Answers `?search=` with members. Which one depends on what the user may do. */
export type PeoplePath = '/users' | '/delegations/people';

export function usePeople(path: PeoplePath, term: string) {
  return useQuery({
    queryKey: ['people', path, term],
    queryFn: () =>
      apiGet<{ users: UserSummaryDto[] }>(`${path}?${new URLSearchParams({ search: term })}`),
    enabled: term.length >= 2,
    placeholderData: keepPreviousData,
  });
}
