import type { CalendarItemDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { formatDay, formatMonth, formatWeekday, itemsOn, monthOf, weeksOf } from './days';
import { itemPath, itemTitle, TYPE_ICONS, TYPE_STYLES } from './items';

/** More than this many items would make one week much higher than the others. */
const MAX_PER_DAY = 3;

/**
 * One month. A laptop shows the names of what is on a day, a phone only small marks. Choosing a day
 * shows everything about it below the month.
 */
export function MonthGrid({
  month,
  items,
  today,
  selectedDay,
  onSelect,
}: {
  month: string;
  items: CalendarItemDto[];
  today: string;
  selectedDay: string;
  onSelect: (day: string) => void;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const weeks = weeksOf(month);

  return (
    <table className="w-full table-fixed border-collapse bg-background">
      <caption className="sr-only">{formatMonth(month)}</caption>
      <thead>
        <tr>
          {weeks[0]?.map((day) => (
            <th
              key={day}
              scope="col"
              className="border border-border bg-surface px-1 py-2 text-xs font-semibold"
            >
              {formatWeekday(day)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week) => (
          <tr key={week[0]}>
            {week.map((day) => {
              const onDay = itemsOn(items, day, config.timezone);
              const isSelected = day === selectedDay;
              return (
                <td
                  key={day}
                  className={cn(
                    'border border-border p-0 align-top md:h-28',
                    monthOf(day) !== month && 'bg-surface',
                  )}
                >
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    aria-current={day === today ? 'date' : undefined}
                    aria-label={t('calendar.dayWithCount', {
                      day: formatDay(day),
                      count: onDay.length,
                    })}
                    onClick={() => onSelect(day)}
                    className={cn(
                      'flex min-h-14 w-full cursor-pointer flex-col items-center gap-1 p-1 hover:bg-surface md:min-h-8 md:items-start',
                      isSelected && 'outline-2 -outline-offset-2 outline-primary',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-sm',
                        monthOf(day) !== month && 'text-muted-foreground',
                        day === today && 'bg-primary font-bold text-primary-foreground',
                      )}
                    >
                      {Number(day.slice(8))}
                    </span>
                    <span className="flex gap-0.5 md:hidden" aria-hidden="true">
                      {onDay.slice(0, MAX_PER_DAY).map((item) => (
                        <span
                          key={item.id}
                          className={cn('h-2 w-2 rounded-full border', TYPE_STYLES[item.type])}
                        />
                      ))}
                    </span>
                  </button>
                  {onDay.length > 0 && (
                    <ul className="hidden space-y-1 px-1 pb-1 md:block">
                      {onDay.slice(0, MAX_PER_DAY).map((item) => (
                        <li key={item.id}>
                          <Chip item={item} />
                        </li>
                      ))}
                      {onDay.length > MAX_PER_DAY && (
                        <li className="px-1 text-xs text-muted-foreground">
                          {t('calendar.more', { count: onDay.length - MAX_PER_DAY })}
                        </li>
                      )}
                    </ul>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Chip({ item }: { item: CalendarItemDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const path = itemPath(item, config);
  const title = itemTitle(item, t);
  const Icon = TYPE_ICONS[item.type];
  const className = cn(
    'flex min-h-6 items-center gap-1 rounded border px-1.5 text-xs font-medium',
    TYPE_STYLES[item.type],
  );
  const content = (
    <>
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span className="truncate">{title}</span>
    </>
  );
  return path ? (
    <Link to={path} title={title} className={cn(className, 'hover:underline')}>
      {content}
    </Link>
  ) : (
    <span title={title} className={className}>
      {content}
    </span>
  );
}
