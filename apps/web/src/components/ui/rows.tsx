import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { EditorLink } from '@/components/layout/editor-route';
import { cn } from '@/lib/cn';

/**
 * The line right above a list, the same on every page: which event, a search field, a part of the
 * list, and in grey what there is to know about it.
 */
export function ListControls({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-3">{children}</div>;
}

/** The fields that filter rows, above them. The first field gets the most room. */
export function FilterBar({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-2 pb-3 *:first:col-span-2 sm:grid-cols-[minmax(0,1fr)_12rem_12rem] sm:*:first:col-span-1">
      {children}
    </div>
  );
}

/**
 * One row of a table: from edge to edge, darker below the mouse when it can be opened, and in the
 * accent colour when it is the one that matters now or that somebody chose.
 */
export const rowClass = ({ isMarked = false, canOpen = true } = {}) =>
  cn(
    'relative -mx-3 px-3 transition-colors has-[input:checked]:bg-accent-surface',
    isMarked ? 'bg-accent-surface' : canOpen && 'hover:bg-surface',
  );

/** The first line of a table made of `Rows`. */
export const rowsHead =
  '-mx-3 gap-x-4 border-b border-border bg-workspace px-3 text-xs font-semibold text-foreground uppercase';

/** The first line of rows on a wide screen. */
export function ColumnNames({
  names,
  columns,
}: {
  names: readonly (string | Column)[];
  /** The same grid as the rows have. */
  columns: string;
}) {
  return (
    <div className={cn(rowsHead, 'hidden min-h-10 items-center py-1 lg:grid', columns)}>
      {names.map((name) => {
        const column = typeof name === 'string' ? { name } : name;
        return <ColumnName key={column.name} column={column} />;
      })}
    </div>
  );
}

export interface Column {
  name: string;
  /** Numbers stand on the right, so that they are easy to compare. Do the same in the cell. */
  isNumber?: boolean;
  /** Clicking the name sorts the rows. */
  sort?: { direction: 'up' | 'down' | null; onClick: () => void };
}

const SORT_ICONS = { up: ArrowUp, down: ArrowDown };

/** The name of a column. Every cell says what it is by itself, so a plain name is only for the eye. */
export function ColumnName({ column: { name, isNumber, sort } }: { column: Column }) {
  const { t } = useTranslation();
  if (!sort) {
    return (
      <span aria-hidden="true" className={cn('max-lg:hidden', isNumber && 'text-end')}>
        {name}
      </span>
    );
  }
  const Icon = sort.direction ? SORT_ICONS[sort.direction] : ArrowUpDown;
  return (
    <button
      type="button"
      onClick={sort.onClick}
      className={cn(
        'inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-control uppercase hover:text-accent-foreground max-lg:hidden',
        isNumber ? 'justify-self-end' : 'justify-self-start',
      )}
    >
      <span className="sr-only">{t('common.sort.by')} </span>
      {name}
      <Icon
        aria-hidden="true"
        className={cn('size-3.5', !sort.direction && 'text-muted-foreground')}
      />
      {sort.direction && <span className="sr-only">{t(`common.sort.${sort.direction}`)}</span>}
    </button>
  );
}

/**
 * Things in columns, with the names of the columns above them. On a phone the cells of one row
 * stand below each other. A link with `rowLink` makes the whole row clickable.
 */
export function Rows<T extends { id: string }>({
  items,
  names = [],
  columns,
  head,
  isMarked,
  children,
}: {
  items: readonly T[];
  /** Leave empty where the columns speak for themselves. */
  names?: readonly (string | Column)[];
  /** The grid on a wide screen, such as `lg:grid-cols-[minmax(0,1fr)_10rem]`. */
  columns: string;
  /** Takes the place of the line with the names, for rows that can be selected. */
  head?: ReactNode;
  /** The rows to look at first, such as a vote that waits for somebody. */
  isMarked?: (item: T) => boolean;
  /** The cells of one row. */
  children: (item: T) => ReactNode;
}) {
  if (items.length === 0) return null;
  const isTable = names.length > 0;
  return (
    <div>
      {head}
      {isTable && !head && <ColumnNames names={names} columns={columns} />}
      <ul className={cn(isTable && 'divide-y divide-border')}>
        {items.map((item) => (
          <li
            key={item.id}
            className={cn(
              rowClass({ isMarked: isMarked?.(item) ?? false }),
              'flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3 lg:grid lg:gap-x-4 lg:py-2.5',
              isTable ? 'lg:min-h-12 lg:py-2' : 'rounded-control hover:bg-workspace',
              columns,
            )}
          >
            {children(item)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The first cell of a row: the name, which opens the whole row. */
export function RowTitle({
  to,
  opensWindow = false,
  headingLevel = 2,
  leading,
  badges,
  note,
  children,
}: {
  to?: string;
  /** What it leads to opens above this page. */
  opensWindow?: boolean;
  headingLevel?: 2 | 3 | 4;
  /** In front of the name, such as a picture. */
  leading?: ReactNode;
  /** After the name. */
  badges?: ReactNode;
  /** One or two sentences below the name. */
  note?: string;
  children: string;
}) {
  const TitleLink = opensWindow ? EditorLink : Link;
  const Heading = `h${headingLevel}` as const;
  return (
    <div className="flex min-w-0 items-center gap-3 max-lg:basis-full">
      {leading}
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Heading className="min-w-0 text-base font-medium wrap-anywhere">
            {to ? (
              <TitleLink to={to} className={rowLink}>
                {children}
              </TitleLink>
            ) : (
              children
            )}
          </Heading>
          {badges}
        </div>
        {note && <p className="line-clamp-2 text-sm wrap-anywhere text-muted-foreground">{note}</p>}
      </div>
    </div>
  );
}

/** Any other cell with text. An empty one takes no room on a phone. */
export function Cell({ isNumber = false, children }: { isNumber?: boolean; children?: ReactNode }) {
  return (
    <div
      className={cn(
        'min-w-0 text-sm wrap-anywhere text-muted-foreground max-lg:empty:hidden max-lg:has-[>span[aria-hidden]:only-child]:hidden',
        isNumber && 'tabular-nums lg:text-end',
      )}
    >
      {children}
    </div>
  );
}

/** Keeps a column readable where there is nothing to say; on a phone there are no columns. */
export function Nothing() {
  return (
    <span aria-hidden="true" className="max-lg:hidden">
      –
    </span>
  );
}

/** The line that closes a list: how many there are, and the way to the next ones. */
export function RowsEnd({ count, children }: { count: string; children?: ReactNode }) {
  return (
    <div className="-mx-3 flex flex-wrap items-center justify-between gap-3 border-t border-border px-3 pt-3">
      <p role="status" className="text-sm text-muted-foreground tabular-nums">
        {count}
      </p>
      {children}
    </div>
  );
}

/** The last cell: buttons, above the link that covers the row. */
export function RowActions({ children }: { children: ReactNode }) {
  return <div className="relative flex justify-end gap-1 max-lg:ms-auto">{children}</div>;
}

/** A few things on a part of a page, each on one line: what it is, and when. */
export function ShortRows({
  items,
  opensWindow = false,
  className,
}: {
  items: readonly {
    id: string;
    to?: string | null;
    title: string;
    note?: ReactNode;
    /** In front of the title, such as the day. The note then stands below the title. */
    leading?: ReactNode;
  }[];
  /** What they lead to opens above this page. */
  opensWindow?: boolean;
  className?: string;
}) {
  const ItemLink = opensWindow ? EditorLink : Link;
  return (
    <ul className={className}>
      {items.map(({ id, to, title, note, leading }) => (
        <li
          key={id}
          className={cn(
            'relative -mx-2 flex gap-x-3 rounded-control px-2 py-2.5 transition-colors has-[a]:hover:bg-workspace',
            leading ? 'items-center' : 'items-baseline justify-between',
          )}
        >
          {leading}
          <div className={cn('min-w-0', !leading && 'contents')}>
            <h3 className="min-w-0 text-sm font-medium wrap-anywhere">
              {to ? (
                <ItemLink to={to} className={rowLink}>
                  {title}
                </ItemLink>
              ) : (
                title
              )}
            </h3>
            {note && <p className="shrink-0 text-sm text-muted-foreground tabular-nums">{note}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Where rows will be, so that the page does not jump when they come. */
export function RowsSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="divide-y divide-border">
      {['w-2/5', 'w-1/3', 'w-1/2', 'w-1/4'].map((width) => (
        <div key={width} className="flex min-h-14 items-center justify-between gap-6">
          <span className={cn('h-3.5 animate-pulse rounded-sm bg-track', width)} />
          <span className="h-3.5 w-20 animate-pulse rounded-sm bg-track" />
        </div>
      ))}
    </div>
  );
}

/** For the row with the names of the columns in a `table`: the same line as above `Rows`. */
export const tableHead =
  'border-b border-border bg-workspace *:h-10 *:text-xs *:font-semibold *:text-foreground *:uppercase';

/** A `table` like `Rows`: from edge to edge, with a thin line between its rows. */
export const tableLines =
  '-mx-3 w-[calc(100%+1.5rem)] border-collapse text-sm [&_tbody_tr]:border-b [&_tbody_tr:last-child]:border-b-0 [&_tfoot_tr]:border-t [&_tr]:border-border [&_:is(td,th)]:px-3 [&_:is(td,th)]:py-2';

export const rowLink = 'underline-offset-4 after:absolute after:inset-0 hover:underline';
