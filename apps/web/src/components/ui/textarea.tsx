import { type TextareaHTMLAttributes, useLayoutEffect, useRef } from 'react';
import { cn } from '@/lib/cn';

/** Room for more than one line. It grows with the text, so there is no corner to drag. */
export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const field = useRef<HTMLTextAreaElement>(null);
  const { value } = props;
  useLayoutEffect(() => {
    if (field.current) fitText(field.current);
  }, [value]);
  return (
    <textarea
      ref={field}
      className={cn('field-control max-h-[50dvh] min-h-28 resize-none', className)}
      {...props}
      onInput={(event) => {
        fitText(event.currentTarget);
        props.onInput?.(event);
      }}
    />
  );
}

function fitText(field: HTMLTextAreaElement) {
  field.style.height = 'auto';
  // While it is out of sight, such as in another part of a form, it has no height to follow.
  if (field.scrollHeight > 0) field.style.height = `${field.scrollHeight + 2}px`;
}
