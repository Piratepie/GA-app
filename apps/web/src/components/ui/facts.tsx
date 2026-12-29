import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Zero is a value too. */
export const hasValue = (value: ReactNode) => Boolean(value) || value === 0;

type Fact = [label: string, value: ReactNode];

/** What there is to know about something: the name of each fact with its value below it. */
export function Facts({
  facts,
  className = 'sm:grid-cols-3',
}: {
  /** Facts without a value are left out. */
  facts: readonly Fact[];
  /** The columns on a wide screen. */
  className?: string;
}) {
  return (
    <dl className={cn('grid grid-cols-2 gap-x-6 gap-y-4', className)}>
      {facts.map(
        ([label, value]) =>
          hasValue(value) && (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="font-semibold wrap-anywhere whitespace-pre-wrap">{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}
