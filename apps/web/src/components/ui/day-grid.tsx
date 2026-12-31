import { ChevronLeft, ChevronRight } from 'lucide-react';
import { type KeyboardEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  addDays,
  addMonths,
  formatDayAs,
  formatMonth,
  formatWeekday,
  monthOf,
  weeksOf,
} from '@/lib/calendarDays';
import { cn } from '@/lib/cn';
import { toLocalInputValue } from '@/lib/dates';
import { Button } from './button';

const formatFullDay = formatDayAs({ dateStyle: 'full' });
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** One month to choose a day from. The arrow keys go through the days, also into another month. */
export function DayGrid({
  value,
  min,
  max,
  onChoose,
}: {
  /** A day such as 2027-03-15, or empty. */
  value: string;
  /** The first and last day somebody may choose. Empty when it does not matter. */
  min: string;
  max: string;
  onChoose: (day: string) => void;
}) {
  const { t } = useTranslation();
  const today = toLocalInputValue(new Date()).slice(0, 10);
  /** A day that nobody may choose cannot have the focus, so the keyboard would get stuck on it. */
  const nearestAllowed = (day: string) => {
    if (min && day < min) return min;
    return max && day > max ? max : day;
  };
  const table = useRef<HTMLTableElement>(null);
  /** The one day that Tab reaches. Its month is on the screen. */
  const [active, setActive] = useState(() => nearestAllowed(value || today));
  const month = monthOf(active);

  const goWithKeys = (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const next = nearestAllowed(addDays(active, step));
    setActive(next);
    requestAnimationFrame(() =>
      table.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus(),
    );
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-1">
        <Button
          size="icon"
          variant="ghost"
          aria-label={t('common.date.previousMonth')}
          onClick={() => setActive(nearestAllowed(`${addMonths(month, -1)}-01`))}
        >
          <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
        </Button>
        <p aria-live="polite" className="font-semibold">
          {formatMonth(month)}
        </p>
        <Button
          size="icon"
          variant="ghost"
          aria-label={t('common.date.nextMonth')}
          onClick={() => setActive(nearestAllowed(`${addMonths(month, 1)}-01`))}
        >
          <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
        </Button>
      </div>
      <table ref={table} className="w-full table-fixed" onKeyDown={goWithKeys}>
        <caption className="sr-only">{formatMonth(month)}</caption>
        <thead>
          <tr>
            {weeksOf(month)[0]?.map((day) => (
              <th
                key={day}
                scope="col"
                className="py-1 text-xs font-semibold text-muted-foreground"
              >
                {formatWeekday(day)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeksOf(month).map((week) => (
            <tr key={week[0]}>
              {week.map((day) => (
                <td key={day} className="p-0 text-center">
                  <button
                    type="button"
                    data-day={day}
                    tabIndex={day === active ? 0 : -1}
                    disabled={nearestAllowed(day) !== day}
                    aria-label={formatFullDay(day)}
                    aria-pressed={day === value}
                    aria-current={day === today ? 'date' : undefined}
                    onClick={() => {
                      setActive(day);
                      onChoose(day);
                    }}
                    className={cn(
                      'inline-grid size-10 cursor-pointer place-items-center rounded-control text-sm tabular-nums hover:bg-workspace disabled:cursor-default disabled:opacity-40 sm:pointer-fine:size-8',
                      monthOf(day) !== month && 'text-muted-foreground',
                      day === today && 'font-bold text-accent-foreground ring-1 ring-primary',
                      day === value &&
                        'bg-primary font-bold text-primary-foreground hover:bg-primary-hover',
                    )}
                  >
                    {Number(day.slice(8))}
                  </button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <Button
        variant="link"
        className="px-1"
        disabled={nearestAllowed(today) !== today}
        onClick={() => {
          setActive(today);
          onChoose(today);
        }}
      >
        {t('common.date.today')}
      </Button>
    </div>
  );
}
