import {
  type StatisticEntityType,
  StatisticEntityTypeSchema,
  type StatisticGranularity,
  type StatisticsOverviewDto,
} from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { labelled, PeopleChart } from '@/components/statistics/PeopleChart';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { apiGet } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { ActivityCard, ByTypeCard, MostReadCard, TurnoutCard } from './cards';
import { GroupsCard } from './GroupsCard';
import { PERIODS, toRange } from './period';

const TYPES = StatisticEntityTypeSchema.options;

function useOverview(filter: { period: string; from: string; until: string; type: string }) {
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
      const params = new URLSearchParams({ ...range, ...(type ? { entityType: type } : {}) });
      const overview = await apiGet<StatisticsOverviewDto>(`/statistics/overview?${params}`);
      return { overview, type, granularity: range.granularity };
    },
    placeholderData: (previous) => previous,
  });
  return { ...query, period, type, isComplete };
}

const NO_DATES = { from: '', until: '' };
const DEFAULTS = { period: 'week', type: '', ...NO_DATES };

export function StatisticsPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [filter, change] = useUrlFilter<Record<keyof typeof DEFAULTS, string>>(DEFAULTS);
  const { data, error, isPlaceholderData, isComplete, period, type } = useOverview(filter);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('statistics.title')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('statistics.intro')}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field id="statistics-period" label={t('statistics.period')}>
          <Select
            id="statistics-period"
            value={period}
            onChange={(event) => change({ period: event.target.value })}
          >
            {PERIODS.map((key) => (
              <option key={key} value={key}>
                {t(`statistics.periods.${key}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="statistics-type" label={t('statistics.content')}>
          <Select
            id="statistics-type"
            value={type ?? ''}
            onChange={(event) => change({ type: event.target.value })}
          >
            <option value="">{t('statistics.everything')}</option>
            {TYPES.map((key) => (
              <option key={key} value={key}>
                {t(`statistics.types.${key}`)}
              </option>
            ))}
          </Select>
        </Field>
        {period === 'custom' &&
          (['from', 'until'] as const).map((key) => (
            <Field key={key} id={`statistics-${key}`} label={t(`statistics.${key}`)}>
              <Input
                id={`statistics-${key}`}
                type="date"
                value={filter[key]}
                onChange={(event) => change({ [key]: event.target.value })}
              />
            </Field>
          ))}
      </div>
      {!isComplete && <Alert variant="info">{t('statistics.chooseDates')}</Alert>}
      {isComplete && error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {isComplete && !data && !error && <Skeleton className="h-96 w-full" />}
      {isComplete && data && !error && (
        <div className={cn('space-y-6 transition-opacity', isPlaceholderData && 'opacity-60')}>
          <Results {...data} />
        </div>
      )}
    </div>
  );
}

function Results({
  overview,
  type,
  granularity,
}: {
  overview: StatisticsOverviewDto;
  type: StatisticEntityType | undefined;
  granularity: StatisticGranularity;
}) {
  const { t } = useTranslation();
  const points = overview.timeline.map(labelled(granularity));

  return (
    <>
      <Tiles overview={overview} type={type} />
      <Card className="space-y-3 p-5">
        <PeopleChart points={points} granularity={granularity} />
        <details className="rounded-lg border border-border">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">
            {t('statistics.perInterval')}
          </summary>
          <table className="w-full text-sm">
            <tbody>
              {points.map(({ start, label, people }) => (
                <tr key={start} className="border-t border-border">
                  <th scope="row" className="px-3 py-1.5 text-left font-normal">
                    {label}
                  </th>
                  <td className="px-3 py-1.5 text-right tabular-nums">{people}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </Card>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <GroupsCard kind="country" groups={overview.countries} />
        <GroupsCard kind="section" groups={overview.sections} />
        <ByTypeCard byType={overview.byType} />
        <MostReadCard items={overview.mostRead} />
        <ActivityCard activity={overview.activity} />
        {overview.turnout && <TurnoutCard votes={overview.turnout} />}
      </div>
      <p className="text-sm text-muted-foreground">
        {t('statistics.privacy', { count: overview.smallestGroup })}
      </p>
    </>
  );
}

function Tiles({
  overview,
  type,
}: {
  overview: StatisticsOverviewDto;
  type: StatisticEntityType | undefined;
}) {
  const { t } = useTranslation();
  const { people, peopleBefore, peopleReturning, accounts, newAccounts } = overview;
  const share = (people === 0 ? 0 : peopleReturning / people).toLocaleString(undefined, {
    style: 'percent',
  });
  const tiles = [
    {
      label: t(type ? 'statistics.tiles.peopleOfType' : 'statistics.tiles.people'),
      value: people,
      hint: t('statistics.tiles.before', { people: peopleBefore.toLocaleString() }),
    },
    {
      label: t('statistics.tiles.returning'),
      value: peopleReturning,
      hint: t('statistics.tiles.returningShare', { percent: share }),
    },
    {
      label: t('statistics.tiles.countries'),
      value: overview.readerCountries,
      hint: t('statistics.tiles.sectionCount', { count: overview.readerSections }),
    },
    {
      label: t('statistics.tiles.accounts'),
      value: accounts,
      hint: t('statistics.tiles.newAccounts', { people: newAccounts.toLocaleString() }),
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map(({ label, value, hint }) => (
        <div key={label} className="rounded-xl border border-border bg-background p-4 shadow-xs">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd>
            <span className="block text-3xl font-semibold">{value.toLocaleString()}</span>
            <span className="text-xs text-muted-foreground">{hint}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
