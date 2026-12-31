import { StatisticEntityTypeSchema } from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import { statisticsGateway } from '@/components/statistics/gateway';
import { PERIODS, toRange } from '@/components/statistics/period';

const NO_DATES = { from: '', until: '' };
export const TYPES = StatisticEntityTypeSchema.options;

export function useOverview(filter: { period: string; from: string; until: string; type: string }) {
  // The address bar can hold anything.
  const period = PERIODS.find((key) => key === filter.period) ?? 'week';
  const type = TYPES.find((key) => key === filter.type);
  const dates = period === 'custom' ? { from: filter.from, until: filter.until } : NO_DATES;
  const isComplete = toRange({ period, ...dates }, Date.now()) !== null;
  const query = useQuery({
    queryKey: ['statistics', 'overview', period, dates, type],
    enabled: isComplete,
    queryFn: async () => {
      const range = toRange({ period, ...dates }, Date.now());
      if (!range) throw new Error('The period is not complete');
      const overview = await statisticsGateway.overview(type, range);
      return { overview, type, granularity: range.granularity };
    },
    placeholderData: (previous) => previous,
  });
  return { ...query, period, type, isComplete };
}
