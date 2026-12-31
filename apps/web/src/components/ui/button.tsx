import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

/**
 * Every button of the app, and every link that looks like one. `variant` says how much it matters and
 * `size` how much room it takes. A `className` only places it: no colours, heights or paddings.
 */
const variants = cva(
  'inline-flex min-w-0 max-w-full cursor-pointer items-center justify-center gap-2 rounded-control border border-transparent text-center text-sm leading-5 font-medium transition-colors disabled:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        // The one thing to do here.
        default:
          'bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-hover',
        // Anything else to do. Pressed or open, it gets a fill.
        outline:
          'disabled:opacity-50 border-input-border/60 bg-background text-foreground hover:border-primary hover:bg-workspace aria-expanded:bg-accent-surface aria-expanded:text-accent-foreground',
        // Without a frame, for icons and small things in a row.
        ghost: 'disabled:opacity-50 text-muted-foreground hover:bg-workspace hover:text-foreground',
        // Leads to where something is managed.
        manage: 'bg-esn-green text-black hover:brightness-95',
        // Takes something away for good.
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive-hover',
        // To say thank you, in the pink of ESN.
        appreciation: 'bg-esn-pink-fill text-white hover:brightness-90',
        // About the procedure, in the orange of the badge that such a question gets.
        procedural: 'bg-esn-orange text-black hover:brightness-90',
        link: 'disabled:opacity-50 text-esn-cyan-text underline-offset-4 hover:underline hover:text-esn-cyan-hover',
      },
      size: {
        default: 'min-h-11 px-3.5 py-2 sm:pointer-fine:min-h-9 sm:pointer-fine:py-1.5',
        // Small only where there is a mouse and room; a finger needs the full height.
        sm: 'min-h-11 px-2.5 py-1 text-xs sm:pointer-fine:min-h-8',
        // The main thing to do on a page, such as asking a question.
        lg: 'min-h-12 px-5 py-2.5 text-base font-medium',
        icon: 'size-11 shrink-0 p-0 sm:pointer-fine:size-9',
        // Floats in the corner of the page, for the one thing people look for all the time.
        floating: 'size-13 shrink-0 rounded-full p-0 shadow-lg',
        // In the header of a page: on a phone there is only room for the icon.
        header:
          'min-h-11 px-3.5 py-2 max-sm:w-11 max-sm:px-0 sm:pointer-fine:min-h-9 sm:pointer-fine:py-1.5',
      },
    },
    compoundVariants: [
      // Text stands at the edge of what is around it.
      { variant: 'link', className: 'px-0' },
      // A faded colour looks broken: a filled button that cannot be pressed is grey.
      {
        variant: ['default', 'destructive', 'appreciation', 'procedural'],
        className: 'disabled:bg-track disabled:text-muted-foreground',
      },
      {
        variant: ['outline', 'ghost'],
        className: 'aria-pressed:bg-accent-surface aria-pressed:text-accent-foreground',
      },
    ],
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

/** The look of a button for a link. Merged, so that the border of a variant wins from the base. */
export const buttonVariants = (options?: Parameters<typeof variants>[0]) => cn(variants(options));

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof variants> {}

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={cn(variants({ variant, size }), className)} {...props} />;
}
