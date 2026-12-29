import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { hasValue } from './facts';

type IconFact = [icon: LucideIcon, label: string, value: ReactNode];

/** What there is to know about something, each fact with its icon. */
export function IconFacts({
  facts,
}: {
  /** Facts without a value are left out. */
  facts: readonly IconFact[];
}) {
  return (
    <dl className="grid gap-x-6 gap-y-4 max-lg:grid-cols-2">
      {facts.map(
        ([Icon, label, value]) =>
          hasValue(value) && (
            <div key={label} className="relative min-w-0 pl-8">
              <dt className="text-sm text-muted-foreground">
                <Icon className="absolute top-1 left-0 size-5" aria-hidden="true" />
                {label}
              </dt>
              <dd className="font-semibold wrap-anywhere">{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}
