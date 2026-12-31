import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import type { ReactNode, RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

export function Dialog({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      {children}
    </BaseDialog.Root>
  );
}

export function DialogContent({
  className,
  bodyClassName,
  children,
  header,
  footer,
  label,
  hasCloseIcon = true,
  initialFocus,
}: {
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
  /** Title and controls that stay visible above the scrolling body. */
  header?: ReactNode;
  /** A persistent action, such as saving a form in the scrolling body. */
  footer?: ReactNode;
  label?: string;
  hasCloseIcon?: boolean;
  initialFocus?: RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation();
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop className="fixed inset-0 z-50 bg-scrim/40 backdrop-blur-[2px] motion-safe:transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0" />
      <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
        <BaseDialog.Popup
          aria-label={label}
          initialFocus={initialFocus}
          className={cn(
            'relative flex max-h-[min(82dvh,35rem)] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-background pb-[env(safe-area-inset-bottom)] shadow-xl motion-safe:transition-[opacity,translate] motion-safe:duration-150 data-ending-style:opacity-0 data-starting-style:translate-y-2 data-starting-style:opacity-0 sm:max-h-[88dvh] sm:rounded-xl sm:pb-0',
            className,
          )}
        >
          {header && <div className="shrink-0 px-5 pt-5 sm:px-6 sm:pt-6">{header}</div>}
          <div
            className={cn(
              // A field that gets the focus never lands below the title or the buttons.
              'min-h-0 scroll-py-20 overflow-y-auto overscroll-contain p-5 sm:p-6',
              bodyClassName,
            )}
          >
            {children}
          </div>
          {footer && <div className="shrink-0 px-5 py-4 sm:px-6">{footer}</div>}
          {hasCloseIcon && (
            <BaseDialog.Close
              aria-label={t('common.closeDialog')}
              className="absolute end-2.5 top-2.5 sm:end-3 sm:top-3 z-20 inline-flex size-11 cursor-pointer items-center justify-center rounded-control bg-background text-muted-foreground hover:bg-workspace hover:text-foreground"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </BaseDialog.Close>
          )}
        </BaseDialog.Popup>
      </div>
    </BaseDialog.Portal>
  );
}

/** The title of a long form in a dialog. It stays in sight, beside the button to close the dialog. */
export function DialogTop({ children }: { children: ReactNode }) {
  return (
    <header className="sticky -top-5 z-10 -mx-5 -mt-5 flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 bg-background px-5 py-3 sm:-top-6 sm:-mx-6 sm:-mt-6 sm:px-6">
      {children}
    </header>
  );
}

/** The buttons at the end of a form in a dialog. They stay in sight when the form is long. */
export function DialogActions({ children }: { children: ReactNode }) {
  return (
    <div className="sticky -bottom-5 z-10 -mx-5 -mb-5 flex flex-wrap justify-end gap-2 bg-background px-5 py-4 max-sm:[&>button]:flex-1 sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:px-6">
      {children}
    </div>
  );
}

export function DialogTitle({
  className,
  isPage = false,
  children,
}: {
  className?: string;
  /** The window has an address of its own, so its title is the main heading. */
  isPage?: boolean;
  children: ReactNode;
}) {
  return (
    <BaseDialog.Title
      render={isPage ? <h1>{children}</h1> : undefined}
      className={cn('pe-10 text-lg leading-snug font-semibold text-foreground', className)}
    >
      {children}
    </BaseDialog.Title>
  );
}

export function DialogDescription({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    // On a phone, the button to close the dialog reaches down to the first line.
    <BaseDialog.Description
      className={cn('mt-1.5 pe-10 text-sm text-pretty text-muted-foreground sm:pe-0', className)}
    >
      {children}
    </BaseDialog.Description>
  );
}
