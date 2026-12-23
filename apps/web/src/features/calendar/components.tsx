import type { CalendarEntryType, CalendarItemDto, CalendarLinkDto } from '@ga-app/shared';
import { MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CategoryBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { formatWhen } from './days';
import { itemPath, itemTitle, linkPath, TYPE_ICONS, TYPE_STYLES } from './items';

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

export function ItemCard({
  item,
  headingLevel = 3,
}: {
  item: CalendarItemDto;
  headingLevel?: 3 | 4;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const Heading = `h${headingLevel}` as const;
  const path = itemPath(item, config);
  const title = itemTitle(item, t);
  // A single link of an automatic item is where its title goes already
  const showsLinks = item.links.length > (item.source === 'MANUAL' ? 0 : 1);
  return (
    <Card className="space-y-2 p-4">
      <TypeBadge type={item.type} />
      <Heading className="font-semibold break-words">
        {path ? (
          <Link to={path} className="underline-offset-4 hover:underline">
            {title}
          </Link>
        ) : (
          title
        )}
      </Heading>
      <ItemFacts item={item} />
      {showsLinks && <LinkList links={item.links} />}
    </Card>
  );
}

export function ItemList({
  items,
  headingLevel = 3,
}: {
  items: CalendarItemDto[];
  headingLevel?: 3 | 4;
}) {
  return (
    <ul className="grid gap-3">
      {items.map((item) => (
        <li key={item.id}>
          <ItemCard item={item} headingLevel={headingLevel} />
        </li>
      ))}
    </ul>
  );
}
