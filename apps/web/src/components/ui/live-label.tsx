import type { ReactNode } from 'react';

/** Says that something goes on now. */
export function LiveLabel({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-sm font-semibold text-accent-foreground">
      <span aria-hidden="true" className="relative flex size-2 shrink-0">
        <span className="absolute inset-0 animate-ping rounded-full bg-esn-pink opacity-60" />
        <span className="relative size-2 rounded-full bg-esn-pink" />
      </span>
      {children}
    </p>
  );
}
