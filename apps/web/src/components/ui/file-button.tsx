import { useRef } from 'react';
import { Button, type ButtonProps } from './button';

type Files = [File, ...File[]];

/** A button to choose a file, which is used at once. Choosing the same file again works too. */
export function FileButton({
  inputLabel,
  accept,
  multiple = false,
  onChoose,
  ...props
}: {
  /** What the file is for, for screen readers. */
  inputLabel: string;
  accept?: string;
  multiple?: boolean;
  onChoose: (files: Files) => void;
} & Omit<ButtonProps, 'onClick' | 'type'>) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        aria-label={inputLabel}
        onChange={(event) => {
          const [first, ...others] = event.target.files ?? [];
          event.target.value = '';
          if (first) onChoose([first, ...others]);
        }}
      />
      <Button {...props} onClick={() => input.current?.click()} />
    </>
  );
}
