import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Alert({
  variant = 'info',
  title,
  children,
  className,
}: {
  variant?: 'error' | 'info' | 'success' | 'warning';
  title?: string;
  children: ReactNode;
  className?: string | undefined;
}) {
  const isUrgent = variant === 'error' || variant === 'warning';
  return (
    <div
      role={isUrgent ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-control border px-3.5 py-3 text-sm',
        variant === 'error' && 'border-danger bg-danger-surface text-danger-text',
        variant === 'warning' && 'border-warning bg-warning-surface text-warning-text',
        variant === 'success' && 'border-success bg-success-surface text-success-text',
        variant === 'info' && 'border-transparent px-0 text-foreground',
        className,
      )}
    >
      {variant === 'error' || variant === 'warning' ? (
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      ) : variant === 'success' ? (
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      ) : (
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
      )}
      <div className="flex-1 space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}
