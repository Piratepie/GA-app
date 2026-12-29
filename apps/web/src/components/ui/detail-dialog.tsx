import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button, type ButtonProps } from './button';
import { DialogContent, DialogDescription, DialogTitle } from './dialog';

/** A short, named task that would otherwise interrupt the page. */
export function DetailDialog({
  title,
  label = title,
  accessibleLabel,
  description,
  className,
  variant = 'outline',
  children,
}: {
  title: string;
  label?: ReactNode;
  accessibleLabel?: string;
  description?: string;
  className?: string;
  variant?: ButtonProps['variant'];
  children: ReactNode;
}) {
  return (
    <BaseDialog.Root>
      <BaseDialog.Trigger
        render={
          <Button
            aria-label={accessibleLabel}
            variant={variant}
            className={cn('wrap-anywhere', className)}
          />
        }
      >
        {label}
      </BaseDialog.Trigger>
      <DialogContent bodyClassName="space-y-3 sm:space-y-4">
        <DialogTitle className="wrap-anywhere">{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
        {children}
      </DialogContent>
    </BaseDialog.Root>
  );
}
