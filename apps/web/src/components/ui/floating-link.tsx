import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { buttonVariants } from './button';

/** The round button in the corner of a page, for the one thing that people look for all the time. */
export function FloatingLink({
  to,
  state,
  label,
  icon: Icon,
  variant = 'default',
  className,
}: {
  to: string;
  state?: unknown;
  label: string;
  icon: LucideIcon;
  /** Green leads to managing, as it always did. */
  variant?: 'default' | 'manage';
  className?: string;
}) {
  return (
    // The room below the page keeps it off the last line.
    <div className={cn('h-12 print:hidden', className)}>
      <Link
        to={to}
        state={state}
        aria-label={label}
        title={label}
        className={cn(
          buttonVariants({ size: 'floating', variant }),
          'fixed end-6 bottom-24 z-30 xl:bottom-6',
        )}
      >
        <Icon className="size-6" aria-hidden="true" />
      </Link>
    </div>
  );
}
