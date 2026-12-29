import type { ReactNode } from 'react';

type Figure = [label: string, value: ReactNode, note?: ReactNode];

/** The few numbers that matter on a page, large and beside each other. */
export function Figures({
  figures,
}: {
  /** Figures without a value are left out. */
  figures: readonly Readonly<Figure>[];
}) {
  return (
    <dl className="flex flex-wrap items-start gap-x-8 gap-y-4 sm:gap-x-12">
      {figures.map(
        ([label, value, note]) =>
          value !== null && (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-2xl font-bold tabular-nums">{value}</dd>
              {note && <dd className="text-sm text-muted-foreground">{note}</dd>}
            </div>
          ),
      )}
    </dl>
  );
}
