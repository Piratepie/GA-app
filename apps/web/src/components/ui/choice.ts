/**
 * The look of one choice in a group: a label around a radio button, or a button with
 * `aria-pressed`. The chosen one gets a dark blue frame, so that it never looks like a button to
 * press.
 */
export const choiceClass =
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-input-border bg-background px-4 py-2 text-left hover:bg-surface has-checked:border-primary has-checked:bg-surface has-checked:font-semibold has-checked:ring-1 has-checked:ring-primary has-disabled:cursor-default has-disabled:text-muted-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring aria-pressed:border-primary aria-pressed:bg-surface aria-pressed:font-semibold aria-pressed:ring-1 aria-pressed:ring-primary';
