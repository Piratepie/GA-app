import type { AgendaItemDto } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { ItemShortcuts, useItemTarget } from './ItemLinks';
import { ItemDuration, StartTime } from './ItemTime';
import type { AgendaTime } from './times';

type RowState = 'now' | 'next' | null;

export function StateBadge({ item, state }: { item: AgendaItemDto; state: RowState }) {
  const { t } = useTranslation();
  if (state === 'now')
    return (
      <Badge variant="default" isLive>
        {t('agenda.now')}
      </Badge>
    );
  if (item.isDone) return <Badge>{t('agenda.done')}</Badge>;
  return state === 'next' && <Badge variant="warning">{t('agenda.nextUp')}</Badge>;
}

interface TableShape {
  /** Something on this day started already. Before that there is only the plan. */
  isUnderWay: boolean;
  canManage: boolean;
  /** With a box to tick an item off. A draft has nothing to tick off yet. */
  canTick: boolean;
}

/** On a wide screen: done, the number, when, the item, how long it takes, its state and the buttons. */
export const itemColumns = ({ isUnderWay, canManage, canTick }: TableShape): string => {
  if (canTick)
    return isUnderWay
      ? 'lg:grid-cols-[2rem_1.25rem_5.5rem_minmax(0,1fr)_13rem_4.5rem_7rem]'
      : 'lg:grid-cols-[2rem_1.25rem_5.5rem_minmax(0,1fr)_6rem_7rem]';
  if (canManage) return 'lg:grid-cols-[1.25rem_5.5rem_minmax(0,1fr)_6rem_3rem]';
  return isUnderWay
    ? 'lg:grid-cols-[1.25rem_5.5rem_minmax(0,1fr)_13rem_4.5rem]'
    : 'lg:grid-cols-[1.25rem_5.5rem_minmax(0,1fr)_6rem]';
};

/** When it is, what it is about, how long it takes, and what there is to read or do. The title opens the details or the topic. */
export function ItemRow({
  item,
  number,
  time,
  day,
  state,
  shape,
  to,
  onTick,
  actions,
}: {
  item: AgendaItemDto;
  number: number;
  time: AgendaTime | undefined;
  /** The one on the screen. */
  day: string | null;
  state: RowState;
  shape: TableShape;
  to: string;
  onTick: (isDone: boolean) => void;
  /** What the team can do with it. */
  actions: ReactNode;
}) {
  const { t } = useTranslation();
  const isCurrent = state === 'now';
  const { isUnderWay, canManage, canTick } = shape;
  const target = useItemTarget(canManage)(item, to);
  // On a phone everything but the box and the buttons stands below each other.
  const start = canTick ? 'max-lg:col-start-3' : 'max-lg:col-start-2';
  return (
    <li
      id={`item-${item.id}`}
      aria-current={isCurrent ? 'step' : undefined}
      className={cn(
        itemColumns(shape),
        'group relative -mx-3 grid min-h-14 items-center gap-x-4 gap-y-1 px-3 py-2 transition-colors max-lg:gap-x-3',
        canTick && 'grid-cols-[1.25rem_1.25rem_minmax(0,1fr)_auto]',
        !canTick && canManage && 'grid-cols-[1.25rem_minmax(0,1fr)_auto]',
        !canManage && 'grid-cols-[1.25rem_minmax(0,1fr)]',
        isCurrent ? 'bg-accent-surface' : target && 'hover:bg-surface',
      )}
    >
      {canTick && (
        <input
          type="checkbox"
          aria-label={t('agenda.tick', { title: item.title })}
          title={t(item.isDone ? 'agenda.markNotDone' : 'agenda.markDone')}
          className="relative z-10 after:absolute after:-inset-3 max-lg:row-start-1"
          checked={item.isDone}
          onChange={(event) => onTick(event.target.checked)}
        />
      )}
      <span className="text-sm font-semibold text-muted-foreground tabular-nums max-lg:row-start-1">
        {number}
      </span>
      {/* On a phone these share one line below the title. */}
      <div
        className={cn(
          'flex flex-wrap items-center gap-x-3 gap-y-1 text-sm tabular-nums lg:contents',
          start,
          'max-lg:-col-end-1',
        )}
      >
        <p className="text-muted-foreground max-lg:empty:hidden">
          <StartTime time={time} day={day} />
        </p>
        <p className="flex flex-wrap gap-x-2 empty:max-lg:hidden lg:order-2">
          <ItemDuration item={item} isCurrent={isCurrent} />
        </p>
        {isUnderWay && (
          // On a phone the box says already that it is done.
          <div
            className={cn(
              'max-lg:empty:hidden lg:order-3',
              canTick && item.isDone && 'max-lg:hidden',
            )}
          >
            <StateBadge item={item} state={state} />
          </div>
        )}
      </div>
      <div className={cn('min-w-0 max-lg:row-start-1 lg:order-1', start)}>
        <h3
          className={cn(
            'min-w-0 font-sans text-base wrap-anywhere',
            item.isDone && !isCurrent ? 'text-muted-foreground' : 'font-semibold',
            isCurrent && 'text-accent-foreground',
          )}
        >
          {target ? (
            <Link
              to={target.to}
              {...(target.isDetails && {
                state: { fromProgramme: true },
                preventScrollReset: true,
                'aria-haspopup': 'dialog',
              })}
              className="after:absolute after:inset-0 group-hover:underline focus-visible:underline"
            >
              {item.title}
            </Link>
          ) : (
            item.title
          )}
        </h3>
        {item.description && (
          <p className="line-clamp-1 text-sm text-muted-foreground">{item.description}</p>
        )}
        <ItemShortcuts item={item} canManage={canManage} detailsTo={to} />
      </div>
      {actions && (
        // No z-index here: the menu of a row has to stay above the buttons of the rows below it.
        <div className="relative ms-auto lg:order-4 max-lg:-col-end-1 max-lg:row-start-1">
          {actions}
        </div>
      )}
    </li>
  );
}
