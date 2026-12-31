import { Info } from 'lucide-react';
import type { ReactNode } from 'react';

/** Something good to know, on the page itself. For what went wrong or needs an answer: `Alert`. */
export function Note({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="flex items-start gap-3 text-sm text-muted-foreground">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
