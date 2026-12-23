import type { ReactNode } from 'react';

/** One frame around rows that open in place. */
export function DisclosureList({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-background empty:hidden">
      {children}
    </div>
  );
}

/** A quiet row for something that people need now and then: a title, one fact, and the rest inside. */
export function Disclosure({
  title,
  fact,
  children,
  className,
}: {
  title: ReactNode;
  fact?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <details className={className}>
      <summary className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2 hover:bg-surface">
        <span className="min-w-0 flex-1 font-semibold break-words">{title}</span>
        {fact && <span className="text-right text-sm text-muted-foreground">{fact}</span>}
      </summary>
      <div className="px-4 pt-1 pb-4">{children}</div>
    </details>
  );
}
