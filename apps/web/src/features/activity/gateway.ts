import type { ActivityCheckDto, ActivityListDto } from '@ga-app/shared';
import { apiGet, withQuery } from '@/lib/api';

export const activityGateway = {
  list: (query: string) => apiGet<ActivityListDto>(`/activity?${query}`),
  check: (fingerprint: string) =>
    apiGet<ActivityCheckDto>(withQuery('/activity/check', { fingerprint })),
};
