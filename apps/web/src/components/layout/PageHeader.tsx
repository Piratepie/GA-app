import type { ReactNode, Ref } from 'react';
import { usePageTitle } from '@/lib/usePageTitle';
import { BackLink } from './BackLink';

/**
 * The top of every page: the way back, badges, the title and what belongs to it. It stands above
 * the content and never in a card, so that the title is always in the same place.
 */
export function PageHeader({
  title,
  titleRef,
  back,
  badges,
  intro,
  actions,
  children,
}: {
  title: string;
  /** To move the focus to the title, when the page changes without loading. */
  titleRef?: Ref<HTMLHeadingElement>;
  back?: { to: string; label: string; className?: string };
  badges?: ReactNode;
  /** One line that explains the page, or the event it is about. */
  intro?: ReactNode;
  /** One or two buttons next to the title of a list. Those of one item go in an `ActionBar` below. */
  actions?: ReactNode;
  /** Facts and buttons of one item, below the title. */
  children?: ReactNode;
}) {
  usePageTitle(title);
  return (
    <header className="space-y-2">
      {back && (
        <BackLink to={back.to} className={back.className}>
          {back.label}
        </BackLink>
      )}
      {badges && <div className="flex flex-wrap items-center gap-2">{badges}</div>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-full min-w-0 space-y-1">
          <h1
            ref={titleRef}
            tabIndex={titleRef ? -1 : undefined}
            className="text-2xl font-bold tracking-tight break-words outline-none"
          >
            {title}
          </h1>
          {intro && <p className="text-sm break-words text-muted-foreground">{intro}</p>}
        </div>
        {actions && (
          <div className="flex max-w-full flex-wrap items-center gap-2 print:hidden">{actions}</div>
        )}
      </div>
      {children}
    </header>
  );
}
