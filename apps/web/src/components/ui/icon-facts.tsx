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
    <dl className="space-y-4">
      {facts.map(
        ([Icon, label, value]) =>
          hasValue(value) && (
            <div key={label} className="relative min-w-0 ps-12">
              <dt className="text-sm text-muted-foreground">
                <Icon className="absolute start-2 top-2.5 size-6 stroke-[1.5]" aria-hidden="true" />
                {label}
              </dt>
              <dd className="text-lg wrap-anywhere">{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}
