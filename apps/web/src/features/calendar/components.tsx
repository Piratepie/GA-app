import {
  type CalendarEntryType,
  type CalendarItemDto,
  type CalendarLinkDto,
  CalendarSource,
  dayIn,
} from '@ga-app/shared';
import { MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Badge, CategoryBadge } from '@/components/ui/badge';
import { Cell, Rows, RowTitle, ShortRows } from '@/components/ui/rows';
import { cn } from '@/lib/cn';
import { formatTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { daysOf, formatHours, formatShortMonth, formatWhen } from './days';
import { itemPath, linkPath } from './domain/itemPath';
import { itemTitle, TYPE_ICON_COLORS, TYPE_ICONS, TYPE_STYLES } from './items';

export function TypeBadge({ type }: { type: CalendarEntryType }) {
  const { t } = useTranslation();
  return <Badge className={TYPE_STYLES[type]}>{t(`calendar.types.${type}`)}</Badge>;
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
        <div aria-hidden="true" className="rounded-control bg-workspace py-1">
          <p className="text-xl leading-6 font-bold tabular-nums">{Number(first.slice(8))}</p>
          <p className="text-sm leading-5 text-muted-foreground">
            {formatShortMonth(first, dayIn(config.timezone, new Date()))}
          </p>
        </div>
      )}
    </div>
  );
}

/** The dates of a list in columns: day, what, which kind, at what time and where. */
export function ItemList({ items }: { items: CalendarItemDto[] }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const dayOf = (item?: CalendarItemDto) => item && daysOf(item, config.timezone).first;
  return (
    <Rows items={items} columns="lg:grid-cols-[3.5rem_minmax(0,1fr)_10rem_8rem_14rem]">
      {(item) => {
        const Icon = TYPE_ICONS[item.type];
        const previous = items[items.indexOf(item) - 1];
        // A single link of an automatic item is where its title goes already
        const showsLinks = item.links.length > (item.source === CalendarSource.MANUAL ? 0 : 1);
        return (
          <>
            <DayColumn item={item} isRepeated={dayOf(previous) === dayOf(item)} />
            <div className="min-w-0 max-lg:basis-[calc(100%-5rem)]">
              <RowTitle to={itemPath(item, config) ?? undefined} headingLevel={3}>
                {itemTitle(item, t)}
              </RowTitle>
              {item.action && (
                <CategoryBadge color={item.actionColor ?? 'light'} name={item.action} />
              )}
              {showsLinks && (
                <div className="relative">
                  <LinkList links={item.links} />
                </div>
              )}
            </div>
            <Cell>
              <Icon
                className={cn('me-1.5 inline size-4', TYPE_ICON_COLORS[item.type])}
                aria-hidden="true"
              />
              {t(`calendar.types.${item.type}`)}
            </Cell>
            <Cell>{formatHours(item, config.timezone)}</Cell>
            <Cell>
              {[item.location, item.target, item.eventName, item.calendarName]
                .filter(Boolean)
                .join(' · ')}
            </Cell>
          </>
        );
      }}
    </Rows>
  );
}

/** The same dates on one line each, for a part of a page. */
export function ShortItemList({ items }: { items: CalendarItemDto[] }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const now = dayIn(config.timezone, new Date());
  return (
    <ShortRows
      items={items.map((item) => {
        const { first } = daysOf(item, config.timezone);
        return {
          id: item.id,
          to: itemPath(item, config),
          title: itemTitle(item, t),
          leading: (
            <span className="flex w-11 shrink-0 flex-col items-center leading-tight">
              <span className="text-lg font-bold tabular-nums">{Number(first.slice(8))}</span>{' '}
              <span className="text-xs text-muted-foreground">{formatShortMonth(first, now)}</span>
            </span>
          ),
          note: !item.isAllDay && formatTime(item.startsAt, config.timezone),
        };
      })}
    />
  );
}
