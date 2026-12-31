import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from './confirm-dialog';

/** Asks before something is deleted. Render it only while it asks. */
export function DeleteDialog({
  title,
  description,
  disabled = false,
  onDelete,
  onClose,
  children,
}: {
  title: string;
  description: string;
  /** While something in `children` still has to be agreed to. */
  disabled?: boolean;
  onDelete: () => Promise<unknown>;
  onClose: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <ConfirmDialog
      open
      title={title}
      description={description}
      confirmLabel={t('common.delete')}
      destructive
      disabled={disabled}
      onConfirm={onDelete}
      onClose={onClose}
    >
      {children}
    </ConfirmDialog>
  );
}
