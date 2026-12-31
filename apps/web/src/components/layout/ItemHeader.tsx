import type { ReactNode } from 'react';
import { usePageTitle } from '@/lib/usePageTitle';
import { BackLink } from './BackLink';

/**
 * The top of the page of one thing, such as a topic, a vote or a proposal: the way back, a large
 * title, one line with its state and facts, and at the other side what somebody can do.
 * A page with a list, or with settings, has a `PageHeader`.
 */
export function ItemHeader({
  title,
  above,
  back,
  badges,
  facts,
  actions,
  children,
}: {
  title: string;
  /** What it is part of, such as the event. */
  above?: string | undefined;
  /** Leave out where the thing is shown on another page, such as Now. */
  back?: { to: string; label: string } | undefined;
  /** Its kind first, then its state. */
  badges?: ReactNode;
  /** In grey after the badges. Use `ItemFact` for one that people must not miss. */
  facts?: ReactNode;
  actions?: ReactNode;
  /** What else belongs to the title, such as the people it is about. */
  children?: ReactNode;
}) {
  usePageTitle(title);
  return (
    <div className="space-y-3">
      {back && <BackLink to={back.to}>{back.label}</BackLink>}
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 flex-1 basis-80 space-y-2">
          <div className="space-y-1">
            {above && <p className="text-sm font-medium wrap-anywhere">{above}</p>}
            <h1 className="text-2xl leading-tight font-medium text-balance wrap-anywhere">
              {title}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm wrap-anywhere text-muted-foreground empty:hidden">
            {badges}
            {facts}
          </div>
          {children}
        </div>
        <div className="flex flex-wrap items-center gap-2 empty:hidden print:hidden">{actions}</div>
      </header>
    </div>
  );
}

/** A fact that matters now, such as until when something is open. */
export function ItemFact({ children }: { children: ReactNode }) {
  return <span className="font-medium text-foreground empty:hidden">{children}</span>;
}
