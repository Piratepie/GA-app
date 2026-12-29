import type {
  StatisticEntityType,
  StatisticGranularity,
  StatisticsOverviewDto,
} from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { labelled, PeopleChart, PeopleTable } from '@/components/statistics/PeopleChart';
import { PERIODS } from '@/components/statistics/period';
import { Alert } from '@/components/ui/alert';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { Field } from '@/components/ui/field';
import { SelectField, toOptions } from '@/components/ui/fields';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { ActivityCard, ByTypeCard, MostReadCard, TurnoutCard } from './cards';
import { GroupsCard } from './GroupsCard';
import { TYPES, useOverview } from './useOverview';

const NO_DATES = { from: '', until: '' };
const DEFAULTS = { period: 'week', type: '', ...NO_DATES };

export function StatisticsPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [filter, change] = useUrlFilter<Record<keyof typeof DEFAULTS, string>>(DEFAULTS);
  const { data, error, isPlaceholderData, isComplete, period, type } = useOverview(filter);

  return (
    <Page>
      <PageHeader title={t('statistics.title')} />
      <div className="grid grid-cols-2 items-start gap-2 sm:gap-3 lg:grid-cols-[repeat(4,minmax(0,14rem))]">
        <SelectField
          id="statistics-period"
          label={t('statistics.period')}
          value={period}
          onChange={(value) => change({ period: value })}
          options={toOptions(PERIODS, (key) => t(`statistics.periods.${key}`))}
        />
        <SelectField
          id="statistics-type"
          label={t('statistics.content')}
          value={type ?? ''}
          onChange={(value) => change({ type: value })}
          options={[
            { id: '', name: t('statistics.everything') },
            ...toOptions(TYPES, (key) => t(`statistics.types.${key}`)),
          ]}
        />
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
        <div aria-busy={isPlaceholderData} className="space-y-8">
          <Results {...data} />
        </div>
      )}
    </Page>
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
  const [tab, setTab] = useState('reach');
  const points = tab === 'reach' ? overview.timeline.map(labelled(granularity)) : [];

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList className="grid grid-cols-3 items-stretch gap-1 sm:flex sm:gap-2">
        <TabsTrigger value="reach" className="min-w-0 px-1 wrap-anywhere sm:px-3.5">
          {t('statistics.reach')}
        </TabsTrigger>
        <TabsTrigger value="groups" className="min-w-0 px-1 wrap-anywhere sm:px-3.5">
          {t('statistics.groups')}
        </TabsTrigger>
        <TabsTrigger value="engagement" className="min-w-0 px-1 wrap-anywhere sm:px-3.5">
          {t('statistics.engagement')}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="reach" className="space-y-4 pt-4 sm:space-y-5 sm:pt-6">
        <Totals overview={overview} type={type} />
        <div className="min-w-0 space-y-3">
          <PeopleChart points={points} granularity={granularity} />
          <DetailDialog title={t('statistics.perInterval')}>
            <PeopleTable title={t('statistics.perInterval')} rows={points} />
          </DetailDialog>
        </div>
      </TabsContent>
      <TabsContent value="groups" className="space-y-4 pt-4 sm:pt-6">
        <div className="grid items-start gap-5 lg:grid-cols-2 lg:gap-8">
          <GroupsCard kind="country" groups={overview.countries} />
          <GroupsCard kind="section" groups={overview.sections} />
        </div>
        <DetailDialog title={t('statistics.privacyTitle')}>
          <p className="text-sm text-muted-foreground">
            {t('statistics.privacy', { count: overview.smallestGroup })}
          </p>
        </DetailDialog>
      </TabsContent>
      <TabsContent value="engagement" className="pt-4 sm:pt-6">
        <div className="grid items-start gap-5 lg:grid-cols-2 lg:gap-8">
          <ByTypeCard byType={overview.byType} />
          <MostReadCard items={overview.mostRead} />
          <ActivityCard activity={overview.activity} />
          {overview.turnout && <TurnoutCard votes={overview.turnout} />}
        </div>
      </TabsContent>
    </Tabs>
  );
}

function Totals({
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
  const totals = [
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
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4 sm:gap-x-5">
      {totals.map(({ label, value, hint }) => (
        <div key={label} className="min-w-0">
          <dt className="text-sm font-semibold break-words">{label}</dt>
          <dd className="text-sm text-muted-foreground">
            <span className="block text-2xl font-bold text-foreground tabular-nums">
              {value.toLocaleString()}
            </span>
            {hint}
          </dd>
        </div>
      ))}
    </dl>
  );
}
