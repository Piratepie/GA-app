import type { ReactNode } from 'react';

/** Where a list has nothing in it: one sentence, with the next step if there is one. */
export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="py-2 text-sm text-muted-foreground italic">{children}</p>;
}
