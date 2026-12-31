import type { StatisticEntityType, StatisticsDto, StatisticsOverviewDto } from '@ga-app/shared';
import { apiGet } from '@/lib/api';
import type { Range } from './period';

export const statisticsGateway = {
  ofItem: (item: { entityType: StatisticEntityType; entityId: string }, range: Range) =>
    apiGet<StatisticsDto>(`/statistics?${new URLSearchParams({ ...item, ...range })}`),
  overview: (entityType: StatisticEntityType | undefined, range: Range) =>
    apiGet<StatisticsOverviewDto>(
      `/statistics/overview?${new URLSearchParams({ ...range, ...(entityType ? { entityType } : {}) })}`,
    ),
};
