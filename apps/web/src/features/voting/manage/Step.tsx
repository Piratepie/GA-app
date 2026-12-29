import type { ReactNode } from 'react';

/** A part of the controls of a vote, under a bar with its title. */
export function Step({
  title,
  description,
  actions,
  children,
}: {
  title: ReactNode;
  description?: string;
  /** At the end of the bar. */
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="min-w-0">
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 rounded-control bg-workspace px-4 py-2">
        <h2 className="font-sans text-base font-bold wrap-anywhere">{title}</h2>
        {actions}
      </header>
      <div className="space-y-4 px-4 pt-4">
        {description && <p className="max-w-prose text-sm text-muted-foreground">{description}</p>}
        {children}
      </div>
    </section>
  );
}
