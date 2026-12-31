import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { DateInput } from './date-input';

/** Every one-line field. A date also gets our own calendar instead of that of the browser. */
export function Input({ className, ...props }: ComponentProps<'input'>) {
  const { type } = props;
  if (type === 'date' || type === 'datetime-local') {
    return (
      <DateInput
        className={className}
        {...props}
        type={type === 'date' ? 'date' : 'datetime-local'}
      />
    );
  }
  return (
    <input
      className={cn('field-control', type === 'search' && 'search-control ps-9', className)}
      {...props}
    />
  );
}
