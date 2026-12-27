import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export const buttonVariants = cva(
  'inline-flex max-w-full items-center justify-center gap-2 rounded-lg text-center text-sm font-semibold [&_svg]:shrink-0 transition-colors active:scale-[0.97] motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary-hover',
        secondary: 'bg-surface text-foreground border border-border hover:border-input-border',
        outline: 'border border-input-border bg-background text-foreground hover:bg-surface',
        ghost: 'text-foreground hover:bg-surface',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive-hover',
        link: 'text-esn-cyan-text underline-offset-4 hover:underline hover:text-esn-cyan-hover',
      },
      size: {
        default: 'min-h-11 px-4 py-2',
        // Small only where there is a mouse and room; a finger needs the full height.
        sm: 'min-h-11 px-3 py-1.5 text-xs sm:pointer-fine:min-h-9',
        lg: 'min-h-12 px-6 py-3 text-base',
        icon: 'h-11 w-11 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends ComponentProps<'button'>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  );
}
