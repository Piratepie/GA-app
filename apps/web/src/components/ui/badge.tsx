import type { CategoryColor } from '@ga-app/shared';
import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { CATEGORY_COLOR_STYLES } from '@/lib/categoryColors';
import { cn } from '@/lib/cn';

const badgeVariants = cva(
  'inline-flex min-w-0 max-w-full items-center gap-1 rounded-sm border px-2 py-0.5 text-sm leading-5 font-bold wrap-anywhere [&>svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-esn-dark-blue text-white',
        secondary: 'border-transparent bg-track text-foreground',
        outline: 'border-transparent bg-track text-foreground',
        destructive: 'border-transparent bg-destructive text-destructive-foreground',
        warning: 'border-transparent bg-esn-orange text-black',
        success: 'border-transparent bg-esn-green text-black',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  },
);

interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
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
