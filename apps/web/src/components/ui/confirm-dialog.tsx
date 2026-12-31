import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAttempt } from '@/lib/useAttempt';
import { Button } from './button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog';
import { ErrorAlert } from './error-alert';

/** Asks before a step that cannot be undone, and shows the error when that step fails. */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  disabled = false,
  onConfirm,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  destructive?: boolean;
  /** While something in `children` still has to be filled in. */
  disabled?: boolean;
  onConfirm: () => Promise<unknown>;
  onClose: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const { isBusy, error, attempt, forgetError } = useAttempt();

  const close = () => {
    forgetError();
    onClose();
  };
  const confirm = async () => {
    if (await attempt(onConfirm)) close();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !isBusy && close()}>
      <DialogContent className="max-w-md">
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
        {children}
        <ErrorAlert error={error} className="mt-4" />
        <div className="mt-6 flex flex-wrap justify-end gap-2 max-sm:[&>button]:flex-1">
          <Button variant="outline" disabled={isBusy} onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            disabled={isBusy || disabled}
            onClick={() => void confirm()}
          >
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
