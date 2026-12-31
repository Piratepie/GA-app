import type { AgendaDto } from '@ga-app/shared';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { formatPeriod, formatTime, minuteOfDay } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { dayGrid, SLOT_MINUTES } from './domain/dayGrid';
import { useItemLinks, useItemTarget } from './ItemLinks';
import { DelayBadge } from './ItemTime';
import { type AgendaTime, type agendaDays, agendaTimes } from './times';

const SLOTS_PER_HOUR = 60 / SLOT_MINUTES;
/** The names of the days are in the first row, and grid lines count from 1. */
const rowOf = (slot: number) => slot + 2;

type Row = ReturnType<typeof agendaDays>['rows'][number];
interface CalendarDay {
  day: string | null;
  rows: Row[];
}

/** The days beside each other, with every item at its time. A full row grows, so all text fits. */
export function AgendaCalendar({
  agenda,
  days,
  linkTo,
}: {
  agenda: AgendaDto;
  days: CalendarDay[];
  linkTo: (itemId: string) => string;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const id = useId();
  const times = agendaTimes(agenda);
  const columns = days.map(({ day, rows }) => ({
    day,
    ...inMinutes(rows, times, config.timezone),
  }));
  const { firstMinute, hours, rows: places } = dayGrid(columns.map(({ items }) => items));
  const untimed = columns.flatMap(({ untimed }) => untimed);
  const hourLabel = (hour: number) =>
    formatTime(new Date((firstMinute + hour * 60) * 60_000).toISOString(), 'UTC');

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto border-b border-border">
        <div
          className="grid"
          style={{
            gridTemplateColumns: `auto repeat(${columns.length}, minmax(9rem, 1fr))`,
            gridTemplateRows: `auto repeat(${hours * SLOTS_PER_HOUR}, minmax(0.375rem, auto))`,
          }}
        >
          {Array.from({ length: hours }, (_, hour) => (
            <div
              key={hourLabel(hour)}
              aria-hidden="true"
              className="col-span-full border-t border-border px-2 pt-0.5 text-sm text-muted-foreground tabular-nums"
              style={{ gridRow: `${rowOf(hour * SLOTS_PER_HOUR)} / span ${SLOTS_PER_HOUR}` }}
            >
              {hourLabel(hour)}
            </div>
          ))}
          {/* Keeps the hours free of items. */}
          <div aria-hidden="true" className="invisible col-start-1 row-start-1 px-2 text-sm">
            00:00 AM
          </div>
          {columns.map(({ day, items }, column) => (
            <section key={day} aria-labelledby={`${id}-${column}`} className="contents">
              <h3
                id={`${id}-${column}`}
                className="row-start-1 border-s border-border bg-workspace px-2 py-2 font-sans text-sm font-semibold"
                style={{ gridColumn: column + 2 }}
              >
                {day}
              </h3>
              <div
                aria-hidden="true"
                className="row-start-2 -row-end-1 border-s border-border"
                style={{ gridColumn: column + 2 }}
              />
              <ol className="contents">
                {items.map(({ id: itemId, row, startsAt, endsAt, delay }) => {
                  const place = places.get(itemId);
                  return (
                    <li
                      key={itemId}
                      id={`item-${itemId}`}
                      aria-current={itemId === agenda.currentItemId ? 'step' : undefined}
                      className="min-w-0 px-1 pb-px"
                      style={{
                        gridColumn: column + 2,
                        gridRow: place && `${rowOf(place.from)} / ${rowOf(place.to)}`,
                      }}
                    >
                      <CalendarItem
                        row={row}
                        period={formatPeriod(startsAt, endsAt, config.timezone)}
                        delay={delay}
                        isCurrent={itemId === agenda.currentItemId}
                        canManage={agenda.canManage}
                        to={linkTo(itemId)}
                      />
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      </div>
      {untimed.length > 0 && (
        <section aria-labelledby={`${id}-untimed`} className="space-y-1">
          <h3 id={`${id}-untimed`} className="font-sans text-sm font-semibold">
            {t('agenda.withoutTime')}
          </h3>
          <ol className="grid gap-1 sm:grid-cols-2">
            {untimed.map((row) => (
              <li key={row.item.id} id={`item-${row.item.id}`}>
                <CalendarItem
                  row={row}
                  period={null}
                  delay={null}
                  isCurrent={row.item.id === agenda.currentItemId}
                  canManage={agenda.canManage}
                  to={linkTo(row.item.id)}
                />
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function CalendarItem({
  row: { item, index },
  period,
  delay,
  isCurrent,
  canManage,
  to,
}: {
  row: Row;
  period: string | null;
  delay: number | null;
  isCurrent: boolean;
  canManage: boolean;
  to: string;
}) {
  const links = useItemLinks()(item);
  const target = useItemTarget(canManage)(item, to);
  const className = cn(
    'flex h-full min-h-6 flex-wrap content-start items-center gap-x-2 rounded-control border-s-4 px-2 py-0.5 text-sm pointer-coarse:min-h-11',
    target && 'hover:underline focus-visible:-outline-offset-2',
    isCurrent
      ? 'border-esn-cyan bg-primary text-primary-foreground'
      : 'border-primary bg-accent-surface text-accent-foreground',
    item.isDone && !isCurrent && 'border-border bg-workspace text-muted-foreground',
  );
  const content = (
    <>
      <span className="font-semibold wrap-anywhere">
        {index + 1}. {item.title}
      </span>
      {period && <span className="tabular-nums">{period}</span>}
      {delay ? <DelayBadge minutes={delay} /> : null}
      {canManage &&
        links.map(({ to: key, icon: Icon }) => (
          <Icon key={key} className="size-3.5" aria-hidden="true" />
        ))}
    </>
  );
  if (!target) return <div className={className}>{content}</div>;
  return (
    <Link
      to={target.to}
      {...(target.isDetails && {
        state: { fromProgramme: true },
        preventScrollReset: true,
        'aria-haspopup': 'dialog',
      })}
      className={className}
    >
      {content}
    </Link>
  );
}

/** Splits the items of a day into those with a time, in minutes since the day began, and the rest. */
function inMinutes(rows: Row[], times: AgendaTime[], timeZone: string) {
  const shown = rows.map((row) => {
    const time = times[row.index];
    // An item that was taken up on another day stays where it was planned.
    const { startsAt = null, endsAt = null } =
      (time?.delay === null && time.planned.startsAt ? time.planned : time) ?? {};
    return { row, startsAt, endsAt, delay: time?.delay ?? null };
  });
  const timed = shown.flatMap(({ startsAt, ...rest }) => (startsAt ? [{ startsAt, ...rest }] : []));
  // Counted from the first item, because one after midnight still belongs to this day.
  const first = timed[0]?.startsAt ?? '';
  const toMinute = (iso: string) =>
    minuteOfDay(first, timeZone) + Math.round((Date.parse(iso) - Date.parse(first)) / 60_000);
  return {
    items: timed.map((entry) => ({
      ...entry,
      id: entry.row.item.id,
      start: toMinute(entry.startsAt),
      end: entry.endsAt ? toMinute(entry.endsAt) : null,
    })),
    untimed: shown.filter(({ startsAt }) => !startsAt).map(({ row }) => row),
  };
}
