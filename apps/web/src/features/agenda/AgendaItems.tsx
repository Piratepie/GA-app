import type { AgendaDto, AgendaItemDto } from '@ga-app/shared';
import { CalendarDays, List } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { EventSwitcher } from '@/components/layout/EventSwitcher';
import { EmptyState } from '@/components/ui/empty-state';
import { rowsHead } from '@/components/ui/rows';
import { Segments } from '@/components/ui/segments';
import { cn } from '@/lib/cn';
import { formatPeriod, formatWeekday } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { AgendaCalendar } from './AgendaCalendar';
import { canMoveItem, movedItem } from './domain/itemOrder';
import { programmePosition } from './domain/position';
import { EditableItems } from './EditableItems';
import { ItemActions } from './ItemActions';
import { ItemDetailsDialog } from './ItemDetailsDialog';
import { ItemRow, itemColumns } from './ItemRow';
import { type AgendaMutation, useChangeAgenda } from './queries';
import { type AgendaTime, agendaDays, agendaTimes, daySummary } from './times';

/** The items of one day, as a list or in a calendar, and the details of the one that is open. */
export function AgendaItems({
  agenda,
  eventId,
  selected,
  chosenItemId,
  onChooseItem,
  isEditing,
}: {
  agenda: AgendaDto;
  eventId: string;
  selected: AgendaItemDto | null;
  /** The day of this item is shown. */
  chosenItemId: string | null;
  onChooseItem: (id: string | null) => void;
  /** The table has fields instead of text. */
  isEditing: boolean;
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
    change.mutate({
      action: 'order',
      itemIds: moved.itemIds,
      previous: agenda.items.map(({ id }) => id),
    });
  };

  // A calendar needs at least one time to start from.
  const canShowCalendar = times.some(({ startsAt }) => startsAt);
  const isCalendar = canShowCalendar && view === 'calendar' && !isEditing;
  // Where there is room, the calendar has all days beside each other.
  const showsAllDays = useMediaQuery('(min-width: 64rem)') && isCalendar;
  const calendarDays = showsAllDays
    ? days.map(({ day, firstItemId }) => ({
        day,
        rows: agendaDays(agenda, config.timezone, firstItemId).rows,
      }))
    : [{ day: shown, rows }];

  const movesFor = (row: number) => ({
    canMove: (by: -1 | 1) => canMoveItem(agenda, rows, row, by),
    onMove: (by: -1 | 1) => move(row, by),
  });

  const programme = isEditing ? (
    <EditableItems
      rows={rows}
      times={times}
      eventId={eventId}
      change={change}
      movesFor={movesFor}
    />
  ) : isCalendar ? (
    <AgendaCalendar agenda={agenda} days={calendarDays} linkTo={linkTo} />
  ) : (
    <ItemList
      agenda={agenda}
      rows={rows}
      times={times}
      day={shown}
      linkTo={linkTo}
      change={change}
      actionsFor={(item, row) => (
        <ItemActions
          item={item}
          eventId={eventId}
          isCurrent={item.id === agenda.currentItemId}
          change={change}
          isNext={item === programmePosition(agenda).next && agenda.isPublished}
          {...movesFor(row)}
        />
      )}
    />
  );

  const choosesDay = days.length > 1 && !showsAllDays;

  return (
    <section aria-label={t('agenda.programme')} className="min-w-0">
      {/* One line of controls right above the table, as on the other pages with a list. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-3">
        <EventSwitcher event={agenda.event} />
        {choosesDay && (
          <Segments
            label={t('agenda.day')}
            value={shown ?? ''}
            options={days.map(({ day, date }) => ({
              id: day ?? '',
              label: date ? formatWeekday(date, config.timezone) : t('agenda.withoutTime'),
            }))}
            onChange={(day) =>
              onChooseItem(days.find((entry) => (entry.day ?? '') === day)?.firstItemId ?? null)
            }
          />
        )}
        {rows.length > 0 && !showsAllDays && (
          <DayFacts agenda={agenda} rows={rows} date={choosesDay ? undefined : shownDay?.date} />
        )}
        {canShowCalendar && !isEditing && (
          <div className="sm:ms-auto">
            <ViewSwitch isCalendar={isCalendar} onChange={setView} />
          </div>
        )}
      </div>
      {agenda.items.length === 0 ? (
        <EmptyState>{t(agenda.canManage ? 'agenda.emptyDraft' : 'agenda.empty')}</EmptyState>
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
          {...movesFor(selectedRow)}
          onClose={closeItem}
        />
      )}
    </section>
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
  change,
  actionsFor,
}: {
  agenda: AgendaDto;
  rows: ReturnType<typeof agendaDays>['rows'];
  times: readonly AgendaTime[];
  day: ReturnType<typeof agendaDays>['shown'];
  linkTo: (itemId: string) => string;
  change: AgendaMutation;
  actionsFor: (item: AgendaItemDto, row: number) => ReactNode;
}) {
  const { t } = useTranslation();
  const isUnderWay = rows.some(({ item }) => item.isDone || item.startedAt !== null);
  const { next } = programmePosition(agenda);
  const { canManage } = agenda;
  const shape = { isUnderWay, canManage, canTick: canManage && (agenda.isPublished || isUnderWay) };
  return (
    <div>
      {/* Every row says what its times are by itself, so this is only for the eye. */}
      <div
        aria-hidden="true"
        className={cn(rowsHead, itemColumns(shape), 'hidden min-h-10 items-center py-1 lg:grid')}
      >
        {shape.canTick && <span>{t('agenda.done')}</span>}
        <span />
        <span>{t('agenda.times.start')}</span>
        <span>{t('agenda.times.item')}</span>
        <span>{t('agenda.times.duration')}</span>
        {isUnderWay && <span>{t('agenda.times.state')}</span>}
      </div>
      <ol className="divide-y divide-border">
        {rows.map(({ item, index }, row) => (
          <ItemRow
            key={item.id}
            item={item}
            number={index + 1}
            time={times[index]}
            day={day}
            state={item.id === agenda.currentItemId ? 'now' : item === next ? 'next' : null}
            shape={shape}
            to={linkTo(item.id)}
            onTick={(isDone) => change.mutate({ action: 'tick', id: item.id, isDone })}
            actions={agenda.canManage ? actionsFor(item, row) : null}
          />
        ))}
      </ol>
    </div>
  );
}

/** From when until when a day goes on, and how much of it is done. */
function DayFacts({
  agenda,
  rows,
  date,
}: {
  agenda: AgendaDto;
  rows: readonly { index: number }[];
  /** When it is not in the buttons beside this already. */
  date: string | undefined;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { startsAt, endsAt, done, total } = daySummary(agenda, rows);
  const facts = [
    date && formatWeekday(date, config.timezone),
    startsAt && formatPeriod(startsAt, endsAt, config.timezone),
    t('agenda.dayItems', { count: total }),
    done > 0 && t('agenda.times.doneCount', { count: done }),
  ];
  return (
    <p className="text-sm text-muted-foreground tabular-nums max-sm:sr-only">
      {facts.filter(Boolean).join(' · ')}
    </p>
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
