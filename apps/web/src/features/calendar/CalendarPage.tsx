import { CalendarEntryTypeSchema, type CalendarItemDto, dayIn } from '@ga-app/shared';
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { FilterPanel } from '@/components/ui/filter-panel';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { IS_REHEARSAL } from '@/lib/basePath';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { useCalendar } from './api';
import { ItemList } from './components';
import {
  addDays,
  addMonths,
  daysOf,
  formatDay,
  formatMonth,
  itemsOn,
  monthOf,
  weeksOf,
} from './days';
import { GoogleCalendarWarning } from './GoogleCalendarWarning';
import { MonthGrid } from './MonthGrid';

/** A little over a year, so that the next assembly is always in the list. */
const DAYS_AHEAD = 400;
const NO_FILTER = { view: 'month', day: '', type: '', eventId: '' };

export function CalendarPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { config } = usePublicConfig();
  const errorMessage = useErrorMessage();
  const events = useEventOptions();
  const [filter, setFilter] = useUrlFilter(NO_FILTER);

  const today = dayIn(config.timezone, new Date());
  const selectedDay = /^\d{4}-\d\d-\d\d$/.test(filter.day) ? filter.day : today;
  const month = monthOf(selectedDay);
  const isList = filter.view === 'list';
  const days = weeksOf(month).flat();
  const { data, error, isLoading } = useCalendar(
    isList ? today : (days[0] ?? selectedDay),
    isList ? addDays(today, DAYS_AHEAD) : (days.at(-1) ?? selectedDay),
  );
  const items = (data?.items ?? []).filter(
    (item) =>
      (!filter.type || item.type === filter.type) &&
      (!filter.eventId || item.eventId === filter.eventId),
  );
  const goTo = (target: string) =>
    setFilter({ day: target === monthOf(today) ? '' : `${target}-01` });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('calendar.title')}
        actions={
          <>
            {/* A practice GA has no contact with Google or other apps */}
            {!can('calendar.manage') && !IS_REHEARSAL && (
              <Link to="/calendar/subscribe" className={buttonVariants({ variant: 'outline' })}>
                {t('calendar.subscribe.title')}
              </Link>
            )}
            {can('calendar.manage') && (
              <ActionBar
                label={t('calendar.manageCalendar')}
                more={[
                  !IS_REHEARSAL && {
                    label: t('calendar.subscribe.title'),
                    to: '/calendar/subscribe',
                  },
                  !IS_REHEARSAL && { label: t('calendar.google.title'), to: '/calendar/google' },
                ]}
              >
                <Link to={`/calendar/new?day=${selectedDay}`} className={buttonVariants()}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t('calendar.add')}
                </Link>
              </ActionBar>
            )}
          </>
        }
      />

      {can('calendar.manage') && !IS_REHEARSAL && <GoogleCalendarWarning />}

      <FilterPanel
        alwaysFolds
        className="lg:grid-cols-3"
        activeCount={[filter.type, filter.eventId].filter(Boolean).length}
        search={
          <Field id="calendar-view" label={t('calendar.view')}>
            <Select
              id="calendar-view"
              value={filter.view}
              onChange={(event) => setFilter({ view: event.target.value })}
            >
              <option value="month">{t('calendar.month')}</option>
              <option value="list">{t('calendar.list')}</option>
            </Select>
          </Field>
        }
      >
        <Field id="calendar-type" label={t('calendar.type')}>
          <Select
            id="calendar-type"
            value={filter.type}
            onChange={(event) => setFilter({ type: event.target.value })}
          >
            <option value="">{t('calendar.allTypes')}</option>
            {CalendarEntryTypeSchema.options.map((type) => (
              <option key={type} value={type}>
                {t(`calendar.types.${type}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="calendar-event" label={t('calendar.assembly')}>
          <Select
            id="calendar-event"
            value={filter.eventId}
            onChange={(event) => setFilter({ eventId: event.target.value })}
          >
            <option value="">{t('calendar.allAssemblies')}</option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.name}
              </option>
            ))}
          </Select>
        </Field>
      </FilterPanel>

      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {isLoading && <Skeleton className="h-96 w-full" />}
      {data && isList && (
        <Upcoming
          items={items.filter((item) => daysOf(item, config.timezone).last >= today)}
          today={today}
        />
      )}
      {data && !isList && (
        <>
          <section aria-labelledby="calendar-month" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="calendar-month" aria-live="polite" className="text-xl font-bold">
                {formatMonth(month)}
              </h2>
              <div className="flex gap-2">
                <Button
                  size="icon"
                  variant="outline"
                  aria-label={t('calendar.previousMonth')}
                  onClick={() => goTo(addMonths(month, -1))}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button variant="outline" onClick={() => setFilter({ day: '' })}>
                  {t('calendar.today')}
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label={t('calendar.nextMonth')}
                  onClick={() => goTo(addMonths(month, 1))}
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
            <MonthGrid
              month={month}
              items={items}
              today={today}
              selectedDay={selectedDay}
              onSelect={(day) => setFilter({ day })}
            />
          </section>
          <Day day={selectedDay} items={itemsOn(items, selectedDay, config.timezone)} />
        </>
      )}
    </div>
  );
}

function Day({ day, items }: { day: string; items: CalendarItemDto[] }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="calendar-day" className="space-y-3">
      <h2 id="calendar-day" className="text-xl font-bold">
        {formatDay(day)}
      </h2>
      {items.length === 0 && <EmptyState icon={CalendarDays}>{t('calendar.emptyDay')}</EmptyState>}
      <ItemList items={items} showsDay={false} />
    </section>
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
    months.set(month, [...(months.get(month) ?? []), item]);
  }
  if (items.length === 0) {
    return <EmptyState icon={CalendarDays}>{t('calendar.empty')}</EmptyState>;
  }
  return [...months].map(([month, ofMonth]) => (
    <section key={month} aria-labelledby={`month-${month}`} className="space-y-3">
      <h2 id={`month-${month}`} className="text-xl font-bold">
        {formatMonth(month)}
      </h2>
      <ItemList items={ofMonth} />
    </section>
  ));
}
