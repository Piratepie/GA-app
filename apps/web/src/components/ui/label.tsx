import type { LabelHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export function Label({
  htmlFor,
  className,
  children,
  ...props
}: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn('block text-sm leading-snug font-semibold text-foreground', className)}
      {...props}
    >
      {children}
    </label>
  );
}
