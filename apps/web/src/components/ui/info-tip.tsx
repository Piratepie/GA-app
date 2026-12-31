import { Info } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { useMenu } from '@/lib/useMenu';

/** A short name that explains itself when somebody presses it, such as a kind of majority. */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const { container, button, isOpen, setIsOpen } = useMenu<HTMLDivElement>();
  return (
    <div ref={container} className="relative w-fit max-w-full">
      <button
        ref={button}
        type="button"
        aria-expanded={isOpen}
        aria-controls={id}
        className="flex min-h-11 cursor-pointer items-center gap-1.5 text-start text-sm font-medium text-muted-foreground hover:text-foreground sm:pointer-fine:min-h-7"
        onClick={() => setIsOpen(!isOpen)}
      >
        {label}
        <Info className="size-4 shrink-0" aria-hidden="true" />
      </button>
      <p
        id={id}
        hidden={!isOpen}
        className="absolute start-0 top-full z-40 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-xl bg-background p-3 text-sm shadow-lg ring-1 ring-border"
      >
        {children}
      </p>
    </div>
  );
}
