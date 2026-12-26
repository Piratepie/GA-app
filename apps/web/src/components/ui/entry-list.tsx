import type { HTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';

/** A list of things to open, such as topics: one frame with a thin line between the rows. */
export function EntryList({ className, ...props }: HTMLAttributes<HTMLUListElement>) {
  return (
    <ul
      className={cn(
        'divide-y divide-border overflow-hidden rounded-xl border border-border bg-background empty:hidden',
        className,
      )}
      {...props}
    />
  );
}

/**
 * One row. The title comes first and is the largest. Use `badges` only for what sets this row apart
 * from the others, and `facts` for the rest.
 */
export function EntryRow({
  title,
  to,
  headingLevel = 2,
  leading,
  badges,
  facts = [],
  actions,
  children,
}: {
  title: string;
  /** Makes the whole row clickable. */
  to?: string | null;
  headingLevel?: 2 | 3 | 4;
  /** In front of the title, such as the day of a date. */
  leading?: ReactNode;
  badges?: ReactNode;
  /** Shown on one grey line. Empty ones are left out. */
  facts?: (string | false | null | undefined)[];
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const Heading = `h${headingLevel}` as const;
  const shownFacts = facts.filter(Boolean);
  return (
    <div
      className={cn(
        'relative flex gap-3 p-4',
        // The day stays next to the title on a phone too
        leading ? 'items-start' : 'flex-col sm:flex-row sm:items-center sm:justify-between',
        to && 'transition-colors focus-within:bg-surface hover:bg-surface',
      )}
    >
      {leading}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Heading className="min-w-0 font-sans text-lg leading-snug font-semibold break-words">
            {to ? (
              <Link to={to} className="after:absolute after:inset-0">
                {title}
              </Link>
            ) : (
              title
            )}
          </Heading>
          {badges && <div className="flex flex-wrap items-center gap-2">{badges}</div>}
        </div>
        {shownFacts.length > 0 && (
          <p className="text-sm break-words text-muted-foreground">{shownFacts.join(' · ')}</p>
        )}
        {children && <div className="relative space-y-1">{children}</div>}
      </div>
      {actions && <div className="relative flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
