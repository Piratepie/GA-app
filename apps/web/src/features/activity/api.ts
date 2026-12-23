import type { ActivityCheckDto, ActivityListDto } from '@ga-app/shared';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api';

export function useActivity(query: string) {
  return useQuery<ActivityListDto, Error>({
    queryKey: ['activity', query],
    queryFn: () => apiGet<ActivityListDto>(`/activity?${query}`),
    placeholderData: keepPreviousData,
  });
}

/** Works out the whole log again, so only when somebody asks for it. */
export function useCheckActivity() {
  return useMutation<ActivityCheckDto, Error, string>({
    mutationFn: (fingerprint) =>
      apiGet<ActivityCheckDto>(
        `/activity/check${fingerprint ? `?${new URLSearchParams({ fingerprint })}` : ''}`,
      ),
  });
}
