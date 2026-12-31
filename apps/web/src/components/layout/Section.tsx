import { type ReactNode, useId } from 'react';

/** A part of a page: its title and what is in it. White space sets it apart, not a box. */
export function Section({
  title,
  badge,
  actions,
  children,
}: {
  title: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 id={id} className="text-lg leading-snug font-semibold wrap-anywhere">
            {title}
          </h2>
          {badge}
        </div>
        {actions}
      </div>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}
