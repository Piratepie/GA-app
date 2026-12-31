import type { CategoryColor } from '@ga-app/shared';
import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { CATEGORY_COLOR_STYLES } from '@/lib/categoryColors';
import { cn } from '@/lib/cn';

const badgeVariants = cva(
  'inline-flex min-w-0 max-w-full items-center gap-1 rounded-sm px-1.5 text-sm leading-5 font-semibold wrap-anywhere [&>svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-esn-dark-blue text-white',
        secondary: 'bg-workspace text-foreground',
        medium: 'bg-medium text-black',
        ended: 'bg-esn-orange text-black',
        destructive: 'bg-destructive text-destructive-foreground',
        warning: 'bg-yellow text-black',
        success: 'bg-esn-green text-black',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  },
);

type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

/** The state of something, filled with its colour, as in the app before this one. */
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

/** What kind of thing it is, filled with its own ESN colour: a category, or a way to vote. */
export function CategoryLabel({ color, name }: { color: CategoryColor; name: string }) {
  const { bg, fg } = CATEGORY_COLOR_STYLES[color];
  return (
    <span className={badgeVariants()} style={{ backgroundColor: bg, color: fg }}>
      {name}
    </span>
  );
}
