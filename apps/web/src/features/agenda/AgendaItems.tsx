import type { AgendaDto, AgendaItemDto } from '@ga-app/shared';
import { CalendarDays, List } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { Segments } from '@/components/ui/segments';
import { CountedTab, Tabs, TabsContent, TabsList } from '@/components/ui/tabs';
import { cn } from '@/lib/cn';
import { formatFullDay, formatPeriod, formatWeekday } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { AgendaCalendar } from './AgendaCalendar';
import { canMoveItem, movedItem } from './domain/itemOrder';
import { ItemDetailsDialog } from './ItemDetailsDialog';
import { COLUMNS, ItemRow } from './ItemRow';
import { useChangeAgenda } from './queries';
import { type AgendaTime, agendaDays, agendaTimes, daySummary } from './times';

/** The items of one day, as a list or in a calendar, and the details of the one that is open. */
export function AgendaItems({
  agenda,
  eventId,
  selected,
  chosenItemId,
  onChooseItem,
}: {
  agenda: AgendaDto;
  eventId: string;
  selected: AgendaItemDto | null;
  /** The day of this item is shown. */
  chosenItemId: string | null;
  onChooseItem: (id: string | null) => void;
}) {
  const change = useChangeAgenda(eventId);
  const { config } = usePublicConfig();
  const { t } = useTranslation();
  const { linkTo, leaveItem, view, setView } = useAgendaAddress();
  useFocusBack(selected?.id);

  const closeItem = () => {
    // The list stays on the day of this item, also when a link opened it.
    if (selected) onChooseItem(selected.id);
    leaveItem();
  };

  const times = agendaTimes(agenda);
  const { days, shown, rows } = agendaDays(agenda, config.timezone, chosenItemId);
  const shownDay = days.find(({ day }) => day === shown);
  const selectedRow = rows.findIndex(({ item }) => item === selected);

  const move = (row: number, by: -1 | 1) => {
    const moved = movedItem(agenda, rows, row, by);
    if (!moved) return;
    // The screen follows to another day.
    onChooseItem(moved.id);
    change.mutate({ action: 'order', itemIds: moved.itemIds });
  };

  // A calendar needs at least one time to start from.
  const canShowCalendar = times.some(({ startsAt }) => startsAt);
  const isCalendar = canShowCalendar && view === 'calendar';
  // Where there is room, the calendar has all days beside each other.
  const showsAllDays = useMediaQuery('(min-width: 64rem)') && isCalendar;
  const calendarDays = showsAllDays
    ? days.map(({ day, firstItemId }) => ({
        day,
        rows: agendaDays(agenda, config.timezone, firstItemId).rows,
      }))
    : [{ day: shown, rows }];

  const programme = isCalendar ? (
    <AgendaCalendar agenda={agenda} days={calendarDays} linkTo={linkTo} />
  ) : (
    <ItemList agenda={agenda} rows={rows} times={times} day={shown} linkTo={linkTo} />
  );

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        {showsAllDays ? (
          <h2 className="font-display text-xl font-semibold">{t('agenda.programme')}</h2>
        ) : (
          <DayHeading agenda={agenda} rows={rows} date={shownDay?.date} />
        )}
        {canShowCalendar && <ViewSwitch isCalendar={isCalendar} onChange={setView} />}
      </div>
      {days.length > 1 && !showsAllDays ? (
        <Tabs
          value={shown ?? ''}
          onValueChange={(day) =>
            onChooseItem(days.find((entry) => entry.day === day)?.firstItemId ?? null)
          }
        >
          <TabsList>
            {days.map(({ day, date, count }) => (
              <CountedTab
                key={day}
                value={day ?? ''}
                label={formatWeekday(date, config.timezone)}
                count={count}
              />
            ))}
          </TabsList>
          <TabsContent value={shown ?? ''}>{programme}</TabsContent>
        </Tabs>
      ) : (
        programme
      )}
      {selected && (
        <ItemDetailsDialog
          key={selected.id}
          item={selected}
          time={times[agenda.items.indexOf(selected)]}
          number={agenda.items.indexOf(selected) + 1}
          eventId={eventId}
          agenda={agenda}
          change={change}
          canMove={(by) => canMoveItem(agenda, rows, selectedRow, by)}
          onMove={(by) => move(selectedRow, by)}
          onClose={closeItem}
        />
      )}
    </>
  );
}

/** The address says which item is open and how the programme looks, so that a link can say it too. */
function useAgendaAddress() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const linkTo = (itemId: string) => {
    const next = new URLSearchParams(params);
    next.set('item', itemId);
    return `?${next}${location.hash}`;
  };
  const leaveItem = () => {
    if (location.state?.fromProgramme) {
      void navigate(-1);
      return;
    }
    const next = new URLSearchParams(params);
    next.delete('item');
    void navigate(
      { search: next.toString(), hash: location.hash },
      { replace: true, preventScrollReset: true },
    );
  };
  const setView = (view: 'list' | 'calendar') => {
    const next = new URLSearchParams(params);
    if (view === 'calendar') next.set('view', view);
    else next.delete('view');
    setParams(next, { replace: true, preventScrollReset: true });
  };
  return { linkTo, leaveItem, view: params.get('view'), setView };
}

/** Closing the details gives the focus back to the item in the list. */
function useFocusBack(selectedId: string | undefined) {
  const previousId = useRef(selectedId);

  useEffect(() => {
    const closedId = previousId.current;
    previousId.current = selectedId;
    if (!closedId || selectedId) return;
    const frame = requestAnimationFrame(() => {
      document
        .getElementById(`item-${closedId}`)
        ?.querySelector('a')
        ?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedId]);
}

/** One day as a list. */
function ItemList({
  agenda,
  rows,
  times,
  day,
  linkTo,
}: {
  agenda: AgendaDto;
  rows: ReturnType<typeof agendaDays>['rows'];
  times: readonly AgendaTime[];
  day: ReturnType<typeof agendaDays>['shown'];
  linkTo: (itemId: string) => string;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={
        rows.some(({ item }) => item.startedAt) ? '[--real-width:14rem]' : '[--real-width:4rem]'
      }
    >
      {/* Every row says what its times are by itself, so this is only for the eye. */}
      <div
        aria-hidden="true"
        className={cn(COLUMNS, 'hidden pb-2 text-xs font-semibold text-muted-foreground lg:grid')}
      >
        <span className="col-start-2">{t('agenda.times.planned')}</span>
        <span>{t('agenda.times.real')}</span>
        <span>{t('agenda.times.item')}</span>
      </div>
      <ol>
        {rows.map(({ item, index }) => (
          <ItemRow
            key={item.id}
            item={item}
            number={index + 1}
            time={times[index]}
            day={day}
            isCurrent={item.id === agenda.currentItemId}
            to={linkTo(item.id)}
          />
        ))}
      </ol>
    </div>
  );
}

/** Which day this is, from when until when it goes on, and how much of it is done. */
function DayHeading({
  agenda,
  rows,
  date,
}: {
  agenda: AgendaDto;
  rows: readonly { index: number }[];
  /** Null while nothing has a time. */
  date: string | undefined;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { startsAt, endsAt, done, total } = daySummary(agenda, rows);
  const facts = [
    startsAt && formatPeriod(startsAt, endsAt, config.timezone),
    t('agenda.dayItems', { count: total }),
    done > 0 && t('agenda.times.doneCount', { count: done }),
  ];
  return (
    <div>
      <h2 className="font-display text-xl font-semibold">
        {date ? formatFullDay(date, config.timezone) : t('agenda.programme')}
      </h2>
      <p className="text-sm text-muted-foreground tabular-nums">
        {facts.filter(Boolean).join(' · ')}
      </p>
    </div>
  );
}

function ViewSwitch({
  isCalendar,
  onChange,
}: {
  isCalendar: boolean;
  onChange: (view: 'list' | 'calendar') => void;
}) {
  const { t } = useTranslation();
  return (
    <Segments
      label={t('agenda.view.label')}
      value={isCalendar ? 'calendar' : 'list'}
      options={[
        { id: 'list', label: t('agenda.view.list'), icon: List },
        { id: 'calendar', label: t('agenda.view.calendar'), icon: CalendarDays },
      ]}
      onChange={onChange}
    />
  );
}
