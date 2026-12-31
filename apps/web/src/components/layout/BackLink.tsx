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
        '-mt-1 flex min-h-11 w-fit max-w-full items-center gap-1 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-primary hover:underline sm:pointer-fine:min-h-7 print:hidden',
        className,
      )}
    >
      <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
      <span className="line-clamp-1 min-w-0 wrap-anywhere">{children}</span>
    </Link>
  );
}
