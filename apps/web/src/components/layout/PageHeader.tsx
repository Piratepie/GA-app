import type { ReactNode, Ref } from 'react';
import { DialogTitle, DialogTop } from '@/components/ui/dialog';
import { usePageTitle } from '@/lib/usePageTitle';
import { BackLink } from './BackLink';
import { useEditorDialog } from './editor-route';

/**
 * The top of every page: the way back, the title with its badges, and the buttons at the other side.
 * What explains the page stands below it.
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
  /** One line that explains the page, or the event it is about, often as an `EventSwitcher`. */
  intro?: ReactNode;
  /** One or two buttons next to the title of a list. Those of one item go in an `ActionBar` below. */
  actions?: ReactNode;
  /** Facts and buttons of one item, below the title. */
  children?: ReactNode;
}) {
  const inDialog = useEditorDialog();
  if (inDialog) {
    return (
      <>
        <DialogTop>
          <DialogTitle className="font-bold wrap-anywhere">{title}</DialogTitle>
          {badges}
        </DialogTop>
        {intro && <Intro>{intro}</Intro>}
        {actions}
        {children}
      </>
    );
  }
  return (
    <header className="space-y-2">
      <DocumentTitle title={title} />
      {back && (
        <div className="pb-1">
          <BackLink to={back.to} className={back.className}>
            {back.label}
          </BackLink>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:gap-x-6">
        <div className="min-w-0 flex-auto sm:flex-1 sm:basis-52">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1
              ref={titleRef}
              tabIndex={titleRef ? -1 : undefined}
              className="min-w-0 text-2xl leading-tight font-medium wrap-anywhere outline-none"
            >
              {title}
            </h1>
            {badges}
          </div>
        </div>
        {actions && (
          <div className="ms-auto flex max-w-full flex-wrap items-center gap-2 print:hidden">
            {actions}
          </div>
        )}
      </div>
      {intro && <Intro>{intro}</Intro>}
      {children}
    </header>
  );
}

function Intro({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-prose text-sm leading-5 wrap-anywhere text-muted-foreground">
      {children}
    </div>
  );
}

function DocumentTitle({ title }: { title: string }) {
  usePageTitle(title);
  return null;
}
