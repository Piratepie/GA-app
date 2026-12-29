/**
 * The look of one choice in a group: a label around a radio button, or a button with
 * `aria-pressed`. The chosen one gets a dark blue frame, so that it never looks like a button to
 * press.
 */
export const choiceClass =
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-border bg-background px-3.5 py-2 text-left transition-colors hover:border-primary has-checked:border-primary has-checked:bg-accent-surface has-checked:font-bold has-disabled:cursor-default has-disabled:text-muted-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring aria-pressed:border-primary aria-pressed:bg-accent-surface aria-pressed:font-bold';
