import { cn } from '@/lib/cn';

function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  return [parts[0], parts.length > 1 ? parts.at(-1) : undefined]
    .map((part) => part?.[0]?.toUpperCase() ?? '')
    .join('');
}

/**
 * Initials only: profile pictures live on ESN Accounts, and loading them would send every visitor's
 * address to another server.
 */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-surface text-sm font-bold text-accent-foreground',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
