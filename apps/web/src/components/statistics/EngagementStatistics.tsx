import type { StatisticEntityType, StatisticGranularity, StatisticsDto } from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Alert } from '@/components/ui/alert';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { apiGet } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { peoplePerInterval, ranking } from './statistics';

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;

const PERIODS = {
  day: { length: DAY_MS - HOUR_MS, granularity: 'HOURLY' },
  week: { length: 6 * DAY_MS, granularity: 'DAILY' },
  month: { length: 29 * DAY_MS, granularity: 'DAILY' },
  year: { length: 334 * DAY_MS, granularity: 'MONTHLY' },
} as const satisfies Record<string, { length: number; granularity: StatisticGranularity }>;
type Period = keyof typeof PERIODS;
const PERIOD_KEYS: readonly Period[] = ['day', 'week', 'month', 'year'];

const ENTITY_TYPES: readonly StatisticEntityType[] = [
  'COMMUNICATIONS',
  'DEADLINES',
  'USEFUL_LINKS',
  'TOPICS',
  'OPPORTUNITIES',
];

/** Hours are shown in local time. Days and months are counted in UTC, so they are named in UTC. */
const FORMATS: Record<StatisticGranularity, Intl.DateTimeFormatOptions> = {
  HOURLY: { hour: '2-digit', minute: '2-digit' },
  DAILY: { day: 'numeric', month: 'short', timeZone: 'UTC' },
  MONTHLY: { month: 'short', year: 'numeric', timeZone: 'UTC' },
};

function useStatistics(entityType: StatisticEntityType, entityId: string | null, period: Period) {
  return useQuery({
    queryKey: ['statistics', entityType, entityId, period],
    queryFn: () => {
      const { length, granularity } = PERIODS[period];
      const now = Date.now();
      const params = new URLSearchParams({
        entityType,
        ...(entityId ? { entityId } : {}),
        since: new Date(now - length).toISOString(),
        to: new Date(now).toISOString(),
        granularity,
      });
      return apiGet<StatisticsDto>(`/statistics?${params}`);
    },
    placeholderData: (previous) => previous,
  });
}

/** How many different people read something: everything of one kind, or one item. */
export function EngagementStatistics({
  item,
}: {
  item?: { entityType: StatisticEntityType; entityId: string };
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [chosenType, setChosenType] = useState<StatisticEntityType>('COMMUNICATIONS');
  const [period, setPeriod] = useState<Period>('week');
  const { data, error, isPlaceholderData } = useStatistics(
    item?.entityType ?? chosenType,
    item?.entityId ?? null,
    period,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-4">
        <div className="w-full sm:w-48">
          <Field id="statistics-period" label={t('statistics.period')}>
            <Select
              id="statistics-period"
              value={period}
              onChange={(event) =>
                setPeriod(PERIOD_KEYS.find((key) => key === event.target.value) ?? 'week')
              }
            >
              {PERIOD_KEYS.map((key) => (
                <option key={key} value={key}>
                  {t(`statistics.periods.${key}`)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {!item && (
          <div className="w-full sm:w-48">
            <Field id="statistics-type" label={t('statistics.content')}>
              <Select
                id="statistics-type"
                value={chosenType}
                onChange={(event) =>
                  setChosenType(
                    ENTITY_TYPES.find((type) => type === event.target.value) ?? 'COMMUNICATIONS',
                  )
                }
              >
                {ENTITY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`statistics.types.${type}`)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}
      </div>
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {data ? (
        <div className={cn('space-y-5 transition-opacity', isPlaceholderData && 'opacity-60')}>
          <Results data={data} granularity={PERIODS[period].granularity} />
        </div>
      ) : (
        !error && <Skeleton className="h-64 w-full" />
      )}
    </div>
  );
}

function Results({
  data,
  granularity,
}: {
  data: StatisticsDto;
  granularity: StatisticGranularity;
}) {
  const { t } = useTranslation();
  const format = new Intl.DateTimeFormat(undefined, FORMATS[granularity]);
  const points = peoplePerInterval(data).map(({ start, people }) => ({
    label: format.format(new Date(start)),
    start,
    people,
  }));

  return (
    <>
      <dl className="grid grid-cols-3 gap-3">
        {(['users', 'sections', 'countries'] as const).map((key) => (
          <div key={key} className="flex flex-col-reverse rounded-lg bg-surface p-3">
            <dt className="text-xs text-muted-foreground">{t(`statistics.totals.${key}`)}</dt>
            <dd className="text-2xl font-semibold">{data.totals[key].toLocaleString()}</dd>
          </div>
        ))}
      </dl>
      <figure className="space-y-2">
        <figcaption className="text-sm font-medium">
          {t(`statistics.chartTitle.${granularity}`)}
        </figcaption>
        {/* The table below holds the same numbers for people who cannot see the chart */}
        <div className="h-56 w-full text-xs" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={points}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              accessibilityLayer={false}
            >
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={{ stroke: 'var(--border)' }}
                tick={{ fill: 'var(--muted-foreground)' }}
                minTickGap={16}
              />
              <YAxis
                allowDecimals={false}
                width={36}
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'var(--muted-foreground)' }}
              />
              <Tooltip
                cursor={{ fill: 'var(--surface)' }}
                content={({ active, payload }) => {
                  const point: unknown = payload?.[0]?.payload;
                  return active && isPoint(point) ? (
                    <div className="rounded-lg border border-border bg-background px-3 py-2 shadow-lg">
                      <p className="text-sm font-semibold">
                        {t('statistics.people', { count: point.people })}
                      </p>
                      <p className="text-muted-foreground">{point.label}</p>
                    </div>
                  ) : null;
                }}
              />
              <Bar
                dataKey="people"
                fill="var(--primary)"
                maxBarSize={24}
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </figure>
      <div className="grid gap-3 md:grid-cols-3">
        <NumbersTable
          title={t('statistics.perInterval')}
          rows={points.map(({ start, label, people }) => ({ key: start, label, people }))}
        />
        <NumbersTable title={t('statistics.perCountry')} rows={ranking(data.usersByCountry)} />
        <NumbersTable title={t('statistics.perSection')} rows={ranking(data.usersBySection)} />
      </div>
    </>
  );
}

function isPoint(value: unknown): value is { label: string; people: number } {
  return typeof value === 'object' && value !== null && 'people' in value && 'label' in value;
}

function NumbersTable({
  title,
  rows,
}: {
  title: string;
  rows: ReadonlyArray<{ key: string; label: string; people: number }>;
}) {
  const { t } = useTranslation();
  return (
    <details className="self-start rounded-lg border border-border">
      <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">
        {title}
      </summary>
      <table className="w-full text-sm">
        <thead className="sr-only">
          <tr>
            <th scope="col">{title}</th>
            <th scope="col">{t('statistics.totals.users')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-t border-border">
              <th scope="row" className="px-3 py-1.5 text-left font-normal break-words">
                {row.label || t('statistics.unknown')}
              </th>
              <td className="px-3 py-1.5 text-right tabular-nums">{row.people}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
