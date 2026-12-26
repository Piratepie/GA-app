import {
  type CalendarEntryType,
  type CalendarItemDto,
  type CalendarLinkDto,
  dayIn,
} from '@ga-app/shared';
import { MapPin } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CategoryBadge } from '@/components/ui/badge';
import { EntryList, EntryRow } from '@/components/ui/entry-list';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { daysOf, formatHours, formatShortMonth, formatWhen } from './days';
import { itemPath, itemTitle, linkPath, TYPE_ICON_COLORS, TYPE_ICONS, TYPE_STYLES } from './items';

export function TypeBadge({ type }: { type: CalendarEntryType }) {
  const { t } = useTranslation();
  const Icon = TYPE_ICONS[type];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        TYPE_STYLES[type],
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {t(`calendar.types.${type}`)}
    </span>
  );
}

/** When, where and for whom. */
export function ItemFacts({ item }: { item: CalendarItemDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  return (
    <div className="space-y-1 text-sm break-words">
      <p>
        <time dateTime={item.startsAt}>{formatWhen(item, config.timezone)}</time>
      </p>
      {item.location && (
        <p className="flex items-start gap-1.5">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0">{item.location}</span>
        </p>
      )}
      {(item.target || item.eventName) && (
        <p className="text-muted-foreground">
          {[item.target, item.eventName].filter(Boolean).join(', ')}
        </p>
      )}
      {item.calendarName && (
        <p className="text-muted-foreground">
          {t('calendar.google.from', { name: item.calendarName })}
        </p>
      )}
      {item.action && (
        <p>
          <CategoryBadge color={item.actionColor ?? 'light'} name={item.action} />
        </p>
      )}
    </div>
  );
}

export function LinkList({ links }: { links: CalendarLinkDto[] }) {
  const { t } = useTranslation();
  return (
    <ul>
      {links.map((link) => (
        <li key={`${link.type}:${link.id}`} className="text-sm break-words">
          <Link
            to={linkPath(link)}
            className="inline-flex min-h-11 max-w-full items-center font-medium text-esn-cyan-text underline-offset-4 hover:underline"
          >
            <span className="min-w-0">
              {t(`calendar.links.${link.type}`)}: {link.name ?? t('calendar.links.hidden')}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function DayColumn({ item, isRepeated }: { item: CalendarItemDto; isRepeated: boolean }) {
  const { config } = usePublicConfig();
  const { first } = daysOf(item, config.timezone);
  return (
    <div className="w-14 shrink-0 text-center">
      <time dateTime={item.startsAt} className="sr-only">
        {formatWhen(item, config.timezone)}
      </time>
      {!isRepeated && (
        <div aria-hidden="true">
          <p className="text-2xl leading-7 font-semibold tabular-nums">{Number(first.slice(8))}</p>
          <p className="text-sm text-muted-foreground">
            {formatShortMonth(first, dayIn(config.timezone, new Date()))}
          </p>
        </div>
      )}
    </div>
  );
}

function ItemRow({
  item,
  headingLevel,
  leading,
}: {
  item: CalendarItemDto;
  headingLevel: 3 | 4;
  leading?: ReactNode;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const Icon = TYPE_ICONS[item.type];
  // A single link of an automatic item is where its title goes already
  const showsLinks = item.links.length > (item.source === 'MANUAL' ? 0 : 1);
  const facts = [
    t(`calendar.types.${item.type}`),
    formatHours(item, config.timezone),
    item.location,
    item.target,
    item.eventName,
    item.calendarName,
  ];
  return (
    <EntryRow
      title={itemTitle(item, t)}
      to={itemPath(item, config)}
      headingLevel={headingLevel}
      leading={leading}
    >
      <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
        <Icon
          className={cn('mt-0.5 h-4 w-4 shrink-0', TYPE_ICON_COLORS[item.type])}
          aria-hidden="true"
        />
        <span className="min-w-0 break-words">{facts.filter(Boolean).join(' · ')}</span>
      </p>
      {item.action && <CategoryBadge color={item.actionColor ?? 'light'} name={item.action} />}
      {showsLinks && <LinkList links={item.links} />}
    </EntryRow>
  );
}

export function ItemList({
  items,
  headingLevel = 3,
  showsDay = true,
}: {
  items: CalendarItemDto[];
  headingLevel?: 3 | 4;
  /** False where a heading above the list already says which day it is. */
  showsDay?: boolean;
}) {
  const { config } = usePublicConfig();
  const dayOf = (item?: CalendarItemDto) => item && daysOf(item, config.timezone).first;
  return (
    <EntryList>
      {items.map((item, index) => (
        <li key={item.id}>
          <ItemRow
            item={item}
            headingLevel={headingLevel}
            leading={
              showsDay && (
                <DayColumn item={item} isRepeated={dayOf(items[index - 1]) === dayOf(item)} />
              )
            }
          />
        </li>
      ))}
    </EntryList>
  );
}
