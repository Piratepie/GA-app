import type { StatisticEntityType, StatisticGranularity, StatisticsDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorAlert } from '@/components/ui/error-alert';
import { SelectField, toOptions } from '@/components/ui/fields';
import { Skeleton } from '@/components/ui/skeleton';
import { TabSet } from '@/components/ui/tabs';
import { labelled, PeopleChart, PeopleTable } from './PeopleChart';
import { RECENT, RECENT_PERIODS, type RecentPeriod } from './period';
import { peoplePerInterval, ranking } from './statistics';
import { useGroupName } from './useGroupName';
import { useStatistics } from './useStatistics';

/** How many different people read one item. The statistics page has the whole app. */
export function EngagementStatistics({
  item,
}: {
  item: { entityType: StatisticEntityType; entityId: string };
}) {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<RecentPeriod>('week');
  const { data, error, isPlaceholderData } = useStatistics(item.entityType, item.entityId, period);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-4">
        <div className="w-full sm:w-48">
          <SelectField
            id="statistics-period"
            label={t('statistics.period')}
            value={period}
            onChange={(value) => setPeriod(RECENT_PERIODS.find((key) => key === value) ?? 'week')}
            options={toOptions(RECENT_PERIODS, (key) => t(`statistics.periods.${key}`))}
          />
        </div>
      </div>
      <ErrorAlert error={error} />
      {data ? (
        <div aria-busy={isPlaceholderData} className="space-y-5">
          <Results data={data} granularity={RECENT[period].granularity} />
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
  const [tab, setTab] = useState('chart');
  const points =
    tab === 'chart' || tab === 'interval' ? peoplePerInterval(data).map(labelled(granularity)) : [];
  const nameOf = useGroupName(data.smallestGroup);

  return (
    <>
      <dl className="grid grid-cols-3 gap-3 px-3 sm:gap-4">
        {(['users', 'sections', 'countries'] as const).map((key) => (
          <div key={key} className="min-w-0">
            <dt className="text-sm wrap-anywhere text-muted-foreground">
              {t(`statistics.totals.${key}`)}
            </dt>
            <dd className="text-xl font-bold wrap-anywhere tabular-nums sm:text-2xl">
              {data.totals[key].toLocaleString()}
            </dd>
          </div>
        ))}
      </dl>
      <TabSet
        value={tab}
        onValueChange={setTab}
        tabs={[
          {
            id: 'chart',
            label: t('statistics.chart'),
            content: <PeopleChart points={points} granularity={granularity} />,
          },
          {
            id: 'interval',
            label: t('statistics.perInterval'),
            content: <PeopleTable title={t('statistics.perInterval')} rows={points} />,
          },
          {
            id: 'country',
            label: t('statistics.countries'),
            content: (
              <PeopleTable
                title={t('statistics.perCountry')}
                rows={ranking(data.usersByCountry, nameOf)}
              />
            ),
          },
          {
            id: 'section',
            label: t('statistics.sections'),
            content: (
              <PeopleTable
                title={t('statistics.perSection')}
                rows={ranking(data.usersBySection, nameOf)}
              />
            ),
          },
        ]}
      />
    </>
  );
}
