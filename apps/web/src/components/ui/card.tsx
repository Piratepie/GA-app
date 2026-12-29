import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** One thing with all that belongs to it: an article, a vote or a ballot. */
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn('min-w-0 rounded-lg bg-surface p-5 shadow-sm ring-1 ring-border', className)}
    >
      {children}
    </div>
  );
}
