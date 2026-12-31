import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

/** A list to choose from. `select-control` in index.css draws the box and the open list. */
export function Select({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <select className={cn('field-control select-control pe-9', className)} {...props}>
      {children}
    </select>
  );
}
