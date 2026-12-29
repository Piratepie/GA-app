import type { AgendaItemDto } from '@ga-app/shared';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { ItemShortcuts } from './ItemLinks';
import { DelayBadge, PlannedTime, RealTime } from './ItemTime';
import type { AgendaTime } from './times';

export function StateBadge({ item, isCurrent }: { item: AgendaItemDto; isCurrent: boolean }) {
  const { t } = useTranslation();
  if (isCurrent) return <Badge variant="success">{t('agenda.now')}</Badge>;
  if (!item.isDone) return null;
  return (
    <span className="flex items-center gap-1 text-sm text-muted-foreground">
      <Check className="size-4" aria-hidden="true" />
      {t('agenda.done')}
    </span>
  );
}

/**
 * On a wide screen: the number, the plan, what came of it, the item, and what there is to do. The
 * list sets `--real-width`: what came of it needs little room before the first item starts.
 */
export const COLUMNS =
  'items-center gap-x-4 lg:grid-cols-[1.5rem_8.5rem_var(--real-width)_minmax(0,1fr)_auto]';

/** When it is, what it is about, and what there is to read or do. The title opens the details. */
export function ItemRow({
  item,
  number,
  time,
  day,
  isCurrent,
  to,
}: {
  item: AgendaItemDto;
  number: number;
  time: AgendaTime | undefined;
  /** The one on the screen. */
  day: string | null;
  isCurrent: boolean;
  to: string;
}) {
  const { t } = useTranslation();
  return (
    <li
      id={`item-${item.id}`}
      aria-current={isCurrent ? 'step' : undefined}
      className={cn(
        COLUMNS,
        'group relative -mx-3 grid min-h-12 rounded-control grid-cols-[1.5rem_minmax(0,1fr)_auto] gap-y-1 px-3 py-2.5 hover:bg-workspace lg:py-2',
        isCurrent && 'bg-accent-surface',
      )}
    >
      <span className="text-sm font-semibold text-muted-foreground tabular-nums max-lg:row-start-1">
        {number}
      </span>
      <p className="text-sm text-muted-foreground tabular-nums max-lg:col-span-2 max-lg:col-start-2 max-lg:empty:hidden">
        <span className="lg:sr-only">{t('agenda.times.planned')}: </span>
        <PlannedTime item={item} time={time} />
      </p>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold tabular-nums max-lg:col-span-2 max-lg:col-start-2 max-lg:empty:hidden">
        <RealTime item={item} time={time} isCurrent={isCurrent} day={day} />
        {time?.delay ? <DelayBadge minutes={time.delay} /> : null}
      </div>
      <div className="min-w-0 max-lg:col-start-2 max-lg:row-start-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3
            className={cn(
              'min-w-0 font-sans text-base wrap-anywhere',
              item.isDone && !isCurrent ? 'text-muted-foreground' : 'font-semibold',
              isCurrent && 'text-accent-foreground',
            )}
          >
            <Link
              to={to}
              state={{ fromProgramme: true }}
              preventScrollReset
              aria-haspopup="dialog"
              className="after:absolute after:inset-0 group-hover:underline focus-visible:underline"
            >
              {item.title}
            </Link>
          </h3>
          <StateBadge item={item} isCurrent={isCurrent} />
        </div>
        {item.description && (
          <p className="line-clamp-1 text-sm text-muted-foreground">{item.description}</p>
        )}
      </div>
      <div className="max-lg:col-start-3 max-lg:row-start-1">
        <ItemShortcuts item={item} detailsTo={to} />
      </div>
    </li>
  );
}
