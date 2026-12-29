import type { StatisticEntityType } from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import { statisticsGateway } from './gateway';
import { type RecentPeriod, recentRange } from './period';

export function useStatistics(
  entityType: StatisticEntityType,
  entityId: string,
  period: RecentPeriod,
) {
  return useQuery({
    queryKey: ['statistics', entityType, entityId, period],
    queryFn: () =>
      statisticsGateway.ofItem({ entityType, entityId }, recentRange(period, Date.now())),
    placeholderData: (previous) => previous,
  });
}
