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
  className?: string;
}) {
  const isUrgent = variant === 'error' || variant === 'warning';
  return (
    <div
      role={isUrgent ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-lg border px-4 py-3 text-sm',
        variant === 'error' && 'border-red-700 bg-red-50 text-red-950',
        variant === 'warning' && 'border-amber-700 bg-amber-50 text-amber-950',
        variant === 'success' && 'border-emerald-700 bg-emerald-50 text-emerald-950',
        variant === 'info' && 'border-border bg-surface text-foreground',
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
