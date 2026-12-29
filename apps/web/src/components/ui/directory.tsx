import { ArrowUpRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { rowLink } from './rows';

/**
 * A few things to choose from, beside each other, such as links or documents. To compare many
 * things with the same facts, use `Rows`.
 */
export function Directory<T extends { id: string }>({
  items,
  children,
}: {
  items: readonly T[];
  /** A `DirectoryEntry`. */
  children: (item: T, index: number) => ReactNode;
}) {
  if (items.length === 0) return null;
  return (
    <ul className="grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item, index) => (
        <li key={item.id} className="min-w-0">
          {children(item, index)}
        </li>
      ))}
    </ul>
  );
}

export function DirectoryEntry({
  title,
  to,
  url,
  headingLevel = 2,
  leading,
  actions,
  children,
}: {
  title: string;
  /** In front of the title, such as an `IconTile`. */
  leading?: ReactNode;
  headingLevel?: 2 | 3;
  /** The menu of who manages it, beside the title. */
  actions?: ReactNode;
  /** What else there is to know, below the title. */
  children?: ReactNode;
} & ({ to: string; url?: never } | { /** Outside the app. */ url: string; to?: never })) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div className="relative flex items-start gap-4">
      {leading}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <Heading className="min-w-0 font-sans text-lg leading-snug font-semibold wrap-anywhere text-esn-cyan-text">
            {url === undefined ? (
              <Link to={to} className={rowLink}>
                {title}
              </Link>
            ) : (
              <a href={url} target="_blank" rel="noopener noreferrer" className={rowLink}>
                {title}
                <ArrowUpRight className="ms-1 inline size-4 align-baseline" aria-hidden="true" />
              </a>
            )}
          </Heading>
          {actions && <div className="relative -my-1.5 shrink-0">{actions}</div>}
        </div>
        {children && (
          <div className="space-y-1.5 text-sm wrap-anywhere text-muted-foreground">{children}</div>
        )}
      </div>
    </div>
  );
}
