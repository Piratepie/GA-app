import { type CalendarEntryType, type CalendarItemDto, CalendarSource } from '@ga-app/shared';
import type { TFunction } from 'i18next';
import { CalendarDays, Hourglass, ListTodo, type LucideIcon } from 'lucide-react';

export const TYPE_ICONS: Record<CalendarEntryType, LucideIcon> = {
  EVENT: CalendarDays,
  DEADLINE: Hourglass,
  TASK: ListTodo,
};

/** One ESN colour for each kind: in the month, in the filters and as a label. */
export const TYPE_STYLES: Record<CalendarEntryType, string> = {
  EVENT: 'bg-esn-dark-blue text-white dark:bg-chart-1 dark:text-black',
  DEADLINE: 'bg-esn-orange text-black',
  TASK: 'bg-esn-cyan text-black',
};

/** The colour of the icon where the type is a word next to it, on a plain background. */
export const TYPE_ICON_COLORS: Record<CalendarEntryType, string> = {
  EVENT: 'text-esn-cyan-text',
  DEADLINE: 'text-esn-orange-text',
  TASK: 'text-muted-foreground',
};

/** What opens the help inside a window. */
export const HELP_SUMMARY =
  'flex min-h-11 w-fit cursor-pointer items-center font-semibold text-esn-cyan-text hover:underline sm:pointer-fine:min-h-8';

/** Automatic items get their name here, so that it can be translated. */
export function itemTitle(item: CalendarItemDto, t: TFunction): string {
  if (item.source === CalendarSource.MANUAL) return item.name;
  if (item.source === CalendarSource.GOOGLE) return item.name || t('calendar.google.noTitle');
  const count = item.links.length || 1;
  return t(`calendar.automatic.${item.source}`, { name: item.name, count });
}
