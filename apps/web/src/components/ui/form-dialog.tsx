import type { FormEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAttempt } from '@/lib/useAttempt';
import { Button, type ButtonProps } from './button';
import { Dialog, DialogActions, DialogContent, DialogDescription, DialogTitle } from './dialog';
import { ErrorAlert } from './error-alert';

/** A form in a window. It closes when `onSubmit` worked, and else stays and says what went wrong. */
export function FormDialog({
  title,
  description,
  className,
  submitLabel,
  submitVariant = 'default',
  extraAction,
  disabled = false,
  onSubmit,
  onClose,
  onCancel = onClose,
  children,
}: {
  title: string;
  description?: string | undefined;
  /** For another width. */
  className?: string;
  submitLabel: ReactNode;
  submitVariant?: ButtonProps['variant'];
  /** Another button beside the one that sends the form. */
  extraAction?: ReactNode;
  /** While something still has to be filled in that the browser does not check. */
  disabled?: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => unknown;
  onClose: () => void;
  /** When leaving without saving is something else, such as going back or asking first. */
  onCancel?: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { isBusy, error, attempt } = useAttempt();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // React would also tell the form around this window, if there is one.
    event.stopPropagation();
    if (disabled) return;
    if (await attempt(() => onSubmit(event))) onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent {...(className && { className })}>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
        <form className="mt-5 space-y-5" onSubmit={(event) => void submit(event)}>
          {children}
          <ErrorAlert error={error} />
          <DialogActions>
            <Button variant="outline" onClick={onCancel}>
              {t('common.cancel')}
            </Button>
            {extraAction}
            <Button type="submit" variant={submitVariant} disabled={isBusy || disabled}>
              {submitLabel}
            </Button>
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}
