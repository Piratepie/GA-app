import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * A main part of the page of one thing, such as the questions of a topic or the ballots of a vote:
 * a large title with its icon at the other end. Two of them stand beside each other in `PageParts`.
 */
export function PagePart({
  title,
  icon: Icon,
  extra,
  isLined = false,
  className,
  children,
}: {
  title: string;
  icon: LucideIcon;
  /** Right after the title, such as a state. */
  extra?: ReactNode;
  /** A line below the title, for a part that does not begin with a list with its own line. */
  isLined?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn('min-w-0 space-y-1', className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-xl font-medium wrap-anywhere">{title}</h2>
          {extra}
        </div>
        <Icon className="size-6 shrink-0" aria-hidden="true" />
      </div>
      {isLined ? (
        <div className="mt-2 space-y-5 border-t border-border pt-4">{children}</div>
      ) : (
        children
      )}
    </section>
  );
}

/** Two parts of a page, equally wide. Below each other where they do not fit. */
export function PageParts({ children }: { children: ReactNode }) {
  return <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-2">{children}</div>;
}
