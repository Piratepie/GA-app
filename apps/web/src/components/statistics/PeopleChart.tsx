import type { StatisticGranularity } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

/** Hours are shown in local time. Days and months are counted in UTC, so they are named in UTC. */
const FORMATS: Record<StatisticGranularity, Intl.DateTimeFormatOptions> = {
  HOURLY: { hour: '2-digit', minute: '2-digit' },
  DAILY: { day: 'numeric', month: 'short', timeZone: 'UTC' },
  MONTHLY: { month: 'short', year: 'numeric', timeZone: 'UTC' },
};

interface ChartPoint {
  start: string;
  label: string;
  people: number;
}

/** Adds the name of its interval to every point. */
export function labelled(granularity: StatisticGranularity) {
  const format = new Intl.DateTimeFormat(undefined, FORMATS[granularity]);
  return ({ start, people }: Omit<ChartPoint, 'label'>): ChartPoint => ({
    label: format.format(new Date(start)),
    start,
    people,
  });
}

/** Use PeopleTable alongside the chart so its values are also available without the graphic. */
export function PeopleChart({
  points,
  granularity,
}: {
  points: readonly ChartPoint[];
  granularity: StatisticGranularity;
}) {
  const { t } = useTranslation();
  return (
    <figure className="space-y-3">
      <figcaption className="text-sm font-semibold text-foreground">
        {t(`statistics.chartTitle.${granularity}`)}
      </figcaption>
      {/* The chart follows a smaller screen a moment later. Until then it must not make the page wider. */}
      <div className="h-56 w-full overflow-hidden text-xs tabular-nums sm:h-64" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={[...points]}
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
              cursor={{ fill: 'var(--surface)', stroke: 'none' }}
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
              maxBarSize={32}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

export function PeopleTable({
  title,
  rows,
}: {
  title: string;
  rows: ReadonlyArray<ChartPoint | { key: string; label: string; people: number }>;
}) {
  const { t } = useTranslation();
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('statistics.nothing')}</p>;
  }
  return (
    <table className="w-full text-sm" aria-label={title}>
      <thead className="sr-only">
        <tr>
          <th scope="col">{title}</th>
          <th scope="col">{t('statistics.totals.users')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={'key' in row ? row.key : row.start}>
            <th scope="row" className="px-3 py-1.5 text-left font-normal break-words">
              {row.label}
            </th>
            <td className="px-3 py-1.5 text-right tabular-nums">{row.people.toLocaleString()}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function isPoint(value: unknown): value is { label: string; people: number } {
  return typeof value === 'object' && value !== null && 'people' in value && 'label' in value;
}
