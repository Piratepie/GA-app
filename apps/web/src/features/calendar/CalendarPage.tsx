import { CalendarEntryTypeSchema, type CalendarItemDto, dayIn } from '@ga-app/shared';
import { CalendarDays, CalendarSync, ChevronLeft, ChevronRight, List, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HeaderLink } from '@/components/layout/HeaderLink';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Segments } from '@/components/ui/segments';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { IS_REHEARSAL } from '@/lib/basePath';
import { addDays, addMonths, formatMonth, monthOf, weeksOf } from '@/lib/calendarDays';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { ConnectDialog, ConnectPart } from './ConnectDialog';
import { ItemList } from './components';
import { DayDialog } from './DayDialog';
import { daysOf, itemsOn } from './days';
import { GoogleCalendarWarning } from './GoogleCalendarWarning';
import { ItemDialog } from './ItemDialog';
import { TYPE_STYLES } from './items';
import { MonthGrid } from './MonthGrid';
import { useCalendar } from './queries';

/** A little over a year, so that the next assembly is always in the list. */
const DAYS_AHEAD = 400;
const NO_FILTER = { view: 'month', day: '', connect: '' };

export function CalendarPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const canManage = can('calendar.manage');
  const { config } = usePublicConfig();
  const [filter, setFilter] = useUrlFilter(NO_FILTER);
  const [opened, setOpened] = useState<CalendarItemDto | null>(null);
  const [openedDay, setOpenedDay] = useState<string | null>(null);

  const today = dayIn(config.timezone, new Date());
  const shownDay = /^\d{4}-\d\d-\d\d$/.test(filter.day) ? filter.day : today;
  const month = monthOf(shownDay);
  const isList = filter.view === 'list';
  const days = weeksOf(month).flat();
  const { data, error, isLoading } = useCalendar(
    isList ? today : (days[0] ?? shownDay),
    isList ? addDays(today, DAYS_AHEAD) : (days.at(-1) ?? shownDay),
  );
  const items = data?.items ?? [];
  const goTo = (target: string) =>
    setFilter({ day: target === monthOf(today) ? '' : `${target}-01` });

  return (
    <Page>
      <PageHeader
        title={t('calendar.title')}
        actions={
          <>
            {!IS_REHEARSAL && (
              <Button
                variant="outline"
                aria-haspopup="dialog"
                onClick={() => setFilter({ connect: ConnectPart.Mine })}
              >
                <CalendarSync className="size-4" aria-hidden="true" />
                {t('calendar.connect.title')}
              </Button>
            )}
            {canManage && (
              <HeaderLink
                to={`/calendar/new?day=${shownDay}`}
                icon={Plus}
                label={t('calendar.add')}
                opensEditor
              />
            )}
          </>
        }
      />
      {canManage && !IS_REHEARSAL && (
        <GoogleCalendarWarning onOpen={() => setFilter({ connect: ConnectPart.App })} />
      )}
      <ErrorAlert error={error} />
      <section aria-labelledby="calendar-month" className="min-w-0 space-y-3">
        <MonthBar
          month={month}
          currentMonth={monthOf(today)}
          isList={isList}
          onGoTo={goTo}
          onChangeView={(view) => setFilter({ view })}
        />
        {isLoading && <Skeleton className="h-96 w-full" />}
        {data && !isList && (
          <>
            <MonthGrid
              month={month}
              items={items}
              today={today}
              canAdd={canManage}
              onOpenDay={setOpenedDay}
              onOpen={setOpened}
            />
            <Legend />
          </>
        )}
        {data && isList && (
          <Upcoming
            items={items.filter((item) => daysOf(item, config.timezone).last >= today)}
            today={today}
          />
        )}
      </section>
      {openedDay && (
        <DayDialog
          day={openedDay}
          items={itemsOn(items, openedDay, config.timezone)}
          canAdd={canManage}
          onOpen={(item) => {
            setOpenedDay(null);
            setOpened(item);
          }}
          onClose={() => setOpenedDay(null)}
        />
      )}
      {filter.connect && !IS_REHEARSAL && (
        <ConnectDialog
          part={filter.connect === ConnectPart.App ? ConnectPart.App : ConnectPart.Mine}
          onChangePart={(connect) => setFilter({ connect })}
          onClose={() => setFilter({ connect: '' })}
        />
      )}
      {opened && <ItemDialog item={opened} onClose={() => setOpened(null)} />}
    </Page>
  );
}

/** Which month this is, the way to another one, and the choice between month and list. */
function MonthBar({
  month,
  currentMonth,
  isList,
  onGoTo,
  onChangeView,
}: {
  month: string;
  currentMonth: string;
  isList: boolean;
  onGoTo: (month: string) => void;
  onChangeView: (view: 'month' | 'list') => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <h2
        id="calendar-month"
        aria-live="polite"
        className="text-xl font-semibold wrap-anywhere sm:min-w-44"
      >
        {isList ? t('calendar.list') : formatMonth(month)}
      </h2>
      {!isList && (
        <div className="flex items-center gap-1">
          <Button
            size="icon"
            variant="ghost"
            aria-label={t('calendar.previousMonth')}
            onClick={() => onGoTo(addMonths(month, -1))}
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label={t('calendar.nextMonth')}
            onClick={() => onGoTo(addMonths(month, 1))}
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </Button>
          {month !== currentMonth && (
            <Button variant="ghost" onClick={() => onGoTo(currentMonth)}>
              {t('calendar.today')}
            </Button>
          )}
        </div>
      )}
      <div className="ms-auto max-w-full min-w-0">
        <Segments
          label={t('calendar.view')}
          value={isList ? 'list' : 'month'}
          options={[
            { id: 'month', label: t('calendar.month'), icon: CalendarDays },
            { id: 'list', label: t('calendar.list'), icon: List },
          ]}
          onChange={onChangeView}
        />
      </div>
    </div>
  );
}

/** What the colours in the month mean. */
function Legend() {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
      {CalendarEntryTypeSchema.options.map((type) => (
        <li key={type} className="flex items-center gap-2">
          <span aria-hidden="true" className={cn('size-2.5 rounded-full', TYPE_STYLES[type])} />
          {t(`calendar.types.${type}`)}
        </li>
      ))}
    </ul>
  );
}

function Upcoming({ items, today }: { items: CalendarItemDto[]; today: string }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const months = new Map<string, CalendarItemDto[]>();
  for (const item of items) {
    const { first } = daysOf(item, config.timezone);
    // What started earlier and still goes on belongs to now
    const month = monthOf(first < today ? today : first);
    const ofMonth = months.get(month);
    if (ofMonth) ofMonth.push(item);
    else months.set(month, [item]);
  }
  if (items.length === 0) {
    return <p className="py-3.5 text-sm text-muted-foreground italic">{t('calendar.empty')}</p>;
  }
  return [...months].map(([month, ofMonth]) => (
    <section key={month} aria-labelledby={`month-${month}`}>
      <h3 id={`month-${month}`} className="pt-4 pb-1 text-base font-semibold">
        {formatMonth(month)}
      </h3>
      <ItemList items={ofMonth} />
    </section>
  ));
}
