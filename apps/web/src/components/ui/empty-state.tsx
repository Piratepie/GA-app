import { Inbox, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Where a list has nothing in it: one sentence, with the next step if there is one. */
export function EmptyState({
  icon: Icon = Inbox,
  children,
}: {
  icon?: LucideIcon;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-muted-foreground">
      <Icon className="h-8 w-8" aria-hidden="true" />
      <p className="max-w-prose">{children}</p>
    </div>
  );
}
