import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { EditorLink } from '@/components/layout/editor-route';
import { cn } from '@/lib/cn';

/** The fields that filter rows, above them. The first field gets the most room. */
export function FilterBar({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-2 pb-3 *:first:col-span-2 sm:grid-cols-[minmax(0,1fr)_12rem_10rem] sm:*:first:col-span-1">
      {children}
    </div>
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
  children,
}: {
  items: readonly T[];
  /** Leave empty where the columns speak for themselves. */
  names?: readonly string[];
  /** The grid on a wide screen, such as `lg:grid-cols-[minmax(0,1fr)_10rem]`. */
  columns: string;
  /** The cells of one row. */
  children: (item: T) => ReactNode;
}) {
  if (items.length === 0) return null;
  return (
    <div>
      {/* Every cell says what it is by itself, so this is only for the eye. */}
      {names.length > 0 && (
        <div
          aria-hidden="true"
          className={cn(
            'mb-1 hidden gap-x-4 rounded-control bg-workspace px-3 py-2.5 text-sm font-semibold lg:grid',
            columns,
          )}
        >
          {names.map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>
      )}
      <ul>
        {items.map((item) => (
          <li
            key={item.id}
            className={cn(
              'relative -mx-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-control px-3 py-3 hover:bg-workspace lg:grid lg:gap-x-4 lg:py-2.5',
              names.length > 0 && 'lg:mx-0',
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
          <Heading className="min-w-0 font-sans text-base font-semibold wrap-anywhere">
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
export function Cell({ children }: { children?: ReactNode }) {
  return (
    <div className="min-w-0 text-sm wrap-anywhere text-muted-foreground max-lg:empty:hidden">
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
  items: readonly { id: string; to?: string | null; title: string; note?: ReactNode }[];
  /** What they lead to opens above this page. */
  opensWindow?: boolean;
  className?: string;
}) {
  const ItemLink = opensWindow ? EditorLink : Link;
  return (
    <ul className={className}>
      {items.map(({ id, to, title, note }) => (
        <li key={id} className="relative flex items-baseline justify-between gap-4 py-2.5">
          <h3 className="min-w-0 font-sans text-sm font-semibold wrap-anywhere">
            {to ? (
              <ItemLink to={to} className={rowLink}>
                {title}
              </ItemLink>
            ) : (
              title
            )}
          </h3>
          {note && <p className="shrink-0 text-sm text-muted-foreground tabular-nums">{note}</p>}
        </li>
      ))}
    </ul>
  );
}

/** For the row with the names of the columns in a `table`: the same bar as above `Rows`. */
export const tableHead =
  '*:bg-workspace *:px-2 *:py-2.5 *:font-semibold *:first:rounded-s-control *:last:rounded-e-control sm:*:px-3';

export const rowLink = 'underline-offset-4 after:absolute after:inset-0 hover:underline';

/** In front of what goes on right now. The words next to it say the same. */
export function LiveDot() {
  return (
    <span
      aria-hidden="true"
      className="me-2 inline-block size-2.5 rounded-full bg-esn-pink align-baseline"
    />
  );
}
