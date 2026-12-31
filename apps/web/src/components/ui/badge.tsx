import type { CategoryColor } from '@ga-app/shared';
import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { CATEGORY_COLOR_STYLES } from '@/lib/categoryColors';
import { cn } from '@/lib/cn';

const badgeVariants = cva(
  'inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-control border px-2 text-sm leading-[1.375rem] font-semibold wrap-anywhere [&>svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'border-accent-foreground/20 bg-accent-surface text-accent-foreground',
        secondary: 'border-border bg-surface text-muted-foreground',
        outline: 'border-border bg-surface text-muted-foreground',
        destructive: 'border-danger/25 bg-danger-surface text-danger',
        warning: 'border-warning/25 bg-warning-surface text-warning',
        success: 'border-success/25 bg-success-surface text-success',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  },
);

interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  /** For something that goes on right now, such as an open vote. */
  isLive?: boolean;
}

/** The state of something, in a pale colour, so that it never looks like a button. */
export function Badge({ className, variant, isLive = false, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {isLive && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function CategoryBadge({ color, name }: { color: CategoryColor; name: string }) {
  const style = CATEGORY_COLOR_STYLES[color];
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-sm font-semibold wrap-anywhere text-muted-foreground">
      <span
        className="size-2 shrink-0 rounded-full border"
        aria-hidden="true"
        style={{ backgroundColor: style.bg, borderColor: style.border }}
      />
      <span className="min-w-0">{name}</span>
    </span>
  );
}
