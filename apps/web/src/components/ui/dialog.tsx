import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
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
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px]" />
      <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4">
        <BaseDialog.Popup
          className={cn(
            'relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-border bg-background p-6 shadow-xl',
            className,
          )}
        >
          {children}
          <BaseDialog.Close
            aria-label={t('common.closeDialog')}
            className="absolute top-3 right-3 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-surface hover:text-foreground"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </BaseDialog.Close>
        </BaseDialog.Popup>
      </div>
    </BaseDialog.Portal>
  );
}

export function DialogTitle({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <BaseDialog.Title className={cn('pr-10 text-lg font-semibold text-foreground', className)}>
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
    <BaseDialog.Description className={cn('mt-1 text-sm text-muted-foreground', className)}>
      {children}
    </BaseDialog.Description>
  );
}
