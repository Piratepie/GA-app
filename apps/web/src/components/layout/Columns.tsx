import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * The main part of a page and, on a wide screen, something next to it. Without anything in `aside`
 * the main part gets a width that is easy to read. On a phone the two are below each other, in the
 * order in which they are on the screen.
 */
export function Columns({
  aside,
  side = 'end',
  size = 'narrow',
  children,
}: {
  aside: ReactNode;
  side?: 'start' | 'end';
  /** `wide` is for text to read, `narrow` for facts and buttons. */
  size?: 'narrow' | 'wide';
  children: ReactNode;
}) {
  const extra = <div className="min-w-0 space-y-5 empty:hidden">{aside}</div>;
  return (
    <div
      className={cn(
        'grid items-start gap-6 lg:gap-8',
        side === 'start'
          ? 'lg:has-[>:first-child:empty]:max-w-3xl'
          : 'lg:has-[>:last-child:empty]:max-w-3xl',
        {
          'start narrow': 'lg:not-has-[>:first-child:empty]:grid-cols-[17rem_minmax(0,1fr)]',
          'start wide': 'lg:not-has-[>:first-child:empty]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]',
          'end narrow': 'lg:not-has-[>:last-child:empty]:grid-cols-[minmax(0,1fr)_17rem]',
          'end wide': 'lg:not-has-[>:last-child:empty]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]',
        }[`${side} ${size}` as const],
      )}
    >
      {side === 'start' && extra}
      <div className="min-w-0 space-y-5">{children}</div>
      {side === 'end' && extra}
    </div>
  );
}
