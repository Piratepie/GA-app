import { type CalendarItemDto, CalendarSource } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EditorLink } from '@/components/layout/editor-route';
import { formatDay, formatMonth, formatWeekday, monthOf, weeksOf } from '@/lib/calendarDays';
import { cn } from '@/lib/cn';
import { formatTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { itemsOn, placesOf, type Segment } from './days';
import { itemTitle, TYPE_STYLES } from './items';

/** More than this many items would make one week much higher than the others. */
const MAX_PER_DAY = 3;

/**
 * One month. A wide screen shows what is on each day, where something of a few days is one bar. A
 * phone shows only marks. Choosing a day opens its list; whoever manages the calendar
 * starts a new entry from an empty one.
 */
export function MonthGrid({
  month,
  items,
  today,
  canAdd,
  onOpenDay,
  onOpen,
}: {
  month: string;
  items: CalendarItemDto[];
  today: string;
  canAdd: boolean;
  onOpenDay: (day: string) => void;
  onOpen: (item: CalendarItemDto) => void;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const weeks = weeksOf(month);

  return (
    <table className="w-full table-fixed border-collapse">
      <caption className="sr-only">{formatMonth(month)}</caption>
      <thead>
        <tr>
          {weeks[0]?.map((day) => (
            <th key={day} scope="col" className="py-2 text-xs font-semibold text-muted-foreground">
              {formatWeekday(day)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week) => {
          const places = placesOf(week, items, config.timezone);
          return (
            <tr key={week[0]} className="divide-x divide-border not-first:border-t border-border">
              {week.map((day, index) => {
                const count = itemsOn(items, day, config.timezone).length;
                const shown = (places[index] ?? []).slice(0, MAX_PER_DAY);
                const hidden = count - shown.filter(Boolean).length;
                const isOutside = monthOf(day) !== month;
                return (
                  <td
                    key={day}
                    className={cn('relative h-14 p-0 align-top md:h-24', isOutside && 'bg-surface')}
                  >
                    <DayButton
                      day={day}
                      count={count}
                      isToday={day === today}
                      canAdd={canAdd}
                      onOpen={() => onOpenDay(day)}
                    >
                      <span
                        className={cn(
                          'flex size-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums',
                          isOutside && 'font-normal text-muted-foreground',
                          day === today && 'bg-primary font-bold text-primary-foreground',
                        )}
                      >
                        {Number(day.slice(8))}
                      </span>
                      <span className="flex gap-0.5 md:hidden" aria-hidden="true">
                        {shown.map(
                          (segment) =>
                            segment && (
                              <span
                                key={segment.item.id}
                                className={cn(
                                  'size-1.5 rounded-full',
                                  TYPE_STYLES[segment.item.type],
                                )}
                              />
                            ),
                        )}
                      </span>
                    </DayButton>
                    <ul className="pointer-events-none relative mt-9.5 hidden space-y-0.5 pb-1.5 md:block">
                      {shown.map((segment, place) =>
                        segment?.length ? (
                          <li key={segment.item.id}>
                            <Bar segment={segment} onOpen={() => onOpen(segment.item)} />
                          </li>
                        ) : (
                          <li key={place} aria-hidden="true" className="h-6" />
                        ),
                      )}
                      {hidden > 0 && (
                        <li className="px-2 text-xs font-semibold text-muted-foreground">
                          {t('calendar.more', { count: hidden })}
                        </li>
                      )}
                    </ul>
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** The whole day can be pressed; what is on it stands above this. An empty day has nothing to open. */
function DayButton({
  day,
  count,
  isToday,
  canAdd,
  onOpen,
  children,
}: {
  day: string;
  count: number;
  isToday: boolean;
  canAdd: boolean;
  onOpen: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const place = 'absolute inset-0 flex flex-col items-center gap-1 p-1.5 md:items-start';
  const pressable = 'cursor-pointer hover:bg-foreground/4 focus-visible:-outline-offset-2';
  const current = isToday ? 'date' : undefined;
  if (count > 0) {
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        aria-current={current}
        aria-label={t('calendar.dayWithCount', { day: formatDay(day), count })}
        onClick={onOpen}
        className={cn(place, pressable)}
      >
        {children}
      </button>
    );
  }
  if (canAdd) {
    return (
      <EditorLink
        to={`/calendar/new?day=${day}`}
        title={t('calendar.newOn', { day: formatDay(day) })}
        aria-label={t('calendar.newOn', { day: formatDay(day) })}
        aria-current={current}
        className={cn(place, pressable)}
      >
        {children}
      </EditorLink>
    );
  }
  return (
    <div aria-current={current} className={place}>
      {children}
    </div>
  );
}

function Bar({
  segment: { item, length, startsHere, endsHere },
  onOpen,
}: {
  segment: Segment<CalendarItemDto>;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const title = itemTitle(item, t);
  const start = startsHere ? 4 : 0;
  const end = endsHere ? 4 : 0;
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      title={title}
      className={cn(
        'pointer-events-auto relative z-10 flex h-6 cursor-pointer items-center gap-1 px-2 text-start text-xs font-semibold hover:brightness-110 focus-visible:-outline-offset-2',
        startsHere && 'rounded-s-sm',
        endsHere && 'rounded-e-sm',
        // What comes from Google is lighter, so that the dates of the assembly itself stand out
        item.source === CalendarSource.GOOGLE ? 'bg-track text-foreground' : TYPE_STYLES[item.type],
      )}
      // Over the lines between the days, so that it is one bar
      style={{ marginInlineStart: start, width: `calc(${length * 100}% - ${start + end}px)` }}
      onClick={onOpen}
    >
      {!item.isAllDay && startsHere && (
        <span className="shrink-0 font-normal tabular-nums max-2xl:hidden">
          {formatTime(item.startsAt, config.timezone)}
        </span>
      )}
      <span className="truncate">{title}</span>
    </button>
  );
}
