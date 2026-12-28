import { type ReactNode, useState } from 'react';

/** One frame around rows that open in place. It does not cut off a menu that opens in a row. */
export function DisclosureList({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-border rounded-xl border border-border bg-background empty:hidden [&>:first-child>summary]:rounded-t-xl [&>:last-child>summary]:rounded-b-xl">
      {children}
    </div>
  );
}

/** A quiet row for what people need now and then: a title, one fact, and the rest inside. */
export function Disclosure({
  title,
  fact,
  isOpenAtFirst = false,
  children,
}: {
  title: string;
  /** What people want to know without opening it. */
  fact?: ReactNode;
  isOpenAtFirst?: boolean;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(isOpenAtFirst);
  return (
    <details open={isOpen} onToggle={(event) => setIsOpen(event.currentTarget.open)}>
      <summary className="-outline-offset-2 flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2 hover:bg-surface">
        <span className="min-w-0 flex-1 font-semibold break-words">{title}</span>
        {fact && <span className="max-w-2/3 text-right text-sm text-muted-foreground">{fact}</span>}
      </summary>
      <div className="px-4 pt-1 pb-4">{children}</div>
    </details>
  );
}
