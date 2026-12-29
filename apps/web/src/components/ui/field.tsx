import { Children, cloneElement, isValidElement, type ReactNode, useId } from 'react';
import { Label } from './label';

/** Label, control and hint, wired together through `id`. */
export function Field({
  id,
  label,
  hint,
  isLabelHidden = false,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  /** Only where a placeholder says the same. Screen readers still hear the label. */
  isLabelHidden?: boolean;
  children: ReactNode;
}) {
  const hintId = useId();
  return (
    <div className="min-w-0 space-y-1 sm:space-y-1.5">
      <Label htmlFor={id} {...(isLabelHidden && { className: 'sr-only' })}>
        {label}
      </Label>
      {hint
        ? Children.map(children, (child) => {
            if (
              !isValidElement<{ id?: string; 'aria-describedby'?: string }>(child) ||
              child.props.id !== id
            )
              return child;
            const description = child.props['aria-describedby'];
            return cloneElement(child, {
              'aria-describedby': description ? `${description} ${hintId}` : hintId,
            });
          })
        : children}
      {hint && (
        <p id={hintId} className="text-sm leading-5 wrap-anywhere text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
