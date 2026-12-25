import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';

/** The way back to the list, above the title of a page that is opened from one. */
export function BackLink({
  to,
  className,
  children,
}: {
  to: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      className={cn(
        '-mt-2 mb-1 flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-esn-cyan-text hover:underline print:hidden',
        className,
      )}
    >
      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      {children}
    </Link>
  );
}
