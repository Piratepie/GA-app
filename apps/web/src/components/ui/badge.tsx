import type { CategoryColor } from '@ga-app/shared';
import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { CATEGORY_COLOR_STYLES } from '@/lib/categoryColors';
import { cn } from '@/lib/cn';

const badgeVariants = cva(
  'inline-flex max-w-full items-center gap-1 wrap-anywhere rounded-full border px-2.5 py-0.5 text-xs font-semibold',
  {
    variants: {
      variant: {
        default: 'border-primary bg-primary text-primary-foreground',
        secondary: 'border-border bg-surface text-foreground',
        outline: 'border-input-border bg-background text-foreground',
        destructive: 'border-danger bg-danger-surface text-danger-text',
        success: 'border-success bg-success-surface text-success-text',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export function CategoryBadge({
  color,
  name,
  className,
}: {
  color: CategoryColor;
  name: string;
  className?: string;
}) {
  const style = CATEGORY_COLOR_STYLES[color];
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center wrap-anywhere rounded-full border px-3 py-1 text-xs font-semibold',
        className,
      )}
      style={{
        backgroundColor: style.bg,
        color: style.fg,
        borderColor: style.border,
      }}
    >
      {name}
    </span>
  );
}
