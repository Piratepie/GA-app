import { Popover } from '@base-ui/react/popover';
import { Check, ChevronDown } from 'lucide-react';
import { type ComponentProps, type KeyboardEvent, useId, useRef, useState } from 'react';
import { cn } from '@/lib/cn';

interface Choice {
  value: string;
  label: string;
  isDisabled: boolean;
}

/** Longer than this between two letters, and somebody starts to type another word. */
const TYPING_PAUSE_MS = 600;

/**
 * A list to choose from, which looks the same in every browser. The real `select` stays below it: it
 * has the value and the focus, so labels, forms and screen readers work as everywhere. Only the
 * list that opens is ours, because browsers draw their own in very different ways.
 */
export function Select({ className, children, ...props }: Omit<ComponentProps<'select'>, 'ref'>) {
  const field = useRef<HTMLSelectElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const listId = useId();
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const isOpen = choices !== null;

  const open = () => {
    if (!field.current || field.current.disabled) return;
    setChoices(
      Array.from(field.current.options, ({ value, label, disabled }) => ({
        value,
        label,
        isDisabled: disabled,
      })),
    );
  };
  const close = () => {
    setChoices(null);
    field.current?.focus();
  };
  const choose = (value: string) => {
    if (field.current && field.current.value !== value) {
      field.current.value = value;
      field.current.dispatchEvent(new Event('change', { bubbles: true }));
    }
    close();
  };

  const openWithKeys = (event: KeyboardEvent) => {
    if (![' ', 'ArrowDown', 'ArrowUp', 'F4'].includes(event.key)) return;
    event.preventDefault();
    open();
  };
  const goWithKeys = (event: KeyboardEvent) => {
    const options: Element[] = [...(list.current?.querySelectorAll('[role=option]:enabled') ?? [])];
    const at = document.activeElement ? options.indexOf(document.activeElement) : -1;
    const goTo = (index: number) => {
      event.preventDefault();
      const option = options[Math.max(0, Math.min(index, options.length - 1))];
      if (option instanceof HTMLElement) option.focus();
    };
    if (event.key === 'ArrowDown') goTo(at + 1);
    else if (event.key === 'ArrowUp') goTo(at - 1);
    else if (event.key === 'Home') goTo(0);
    else if (event.key === 'End') goTo(options.length - 1);
    else if (event.key === 'Tab') {
      event.preventDefault();
      close();
    } else if (event.key.length === 1 && event.key !== ' ') {
      const isSameWord = event.timeStamp - typed.current.at < TYPING_PAUSE_MS;
      const text = (isSameWord ? typed.current.text : '') + event.key.toLowerCase();
      typed.current = { text, at: event.timeStamp };
      const found = options.findIndex((option) =>
        option.textContent?.trim().toLowerCase().startsWith(text),
      );
      if (found >= 0) goTo(found);
    }
  };

  return (
    <div className={cn('group relative w-full min-w-0', className)}>
      <select
        {...props}
        ref={field}
        className="field-control pointer-events-none appearance-none truncate pe-9 group-hover:enabled:border-foreground"
        onKeyDown={openWithKeys}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground transition-transform',
          isOpen && 'rotate-180',
        )}
      />
      {/* For a mouse or a finger. The keyboard and screen readers use the field itself. */}
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        disabled={props.disabled}
        onClick={() => (isOpen ? close() : open())}
        className="absolute inset-0 cursor-pointer rounded-control disabled:cursor-not-allowed"
      />
      <Popover.Root open={isOpen} onOpenChange={(next) => !next && close()}>
        <Popover.Portal>
          <Popover.Positioner className="z-60" anchor={field} sideOffset={6} align="start">
            <Popover.Popup
              initialFocus={() =>
                list.current?.querySelector<HTMLElement>('[aria-selected=true]') ?? true
              }
              className="settle-in max-h-[min(20rem,var(--available-height))] max-w-[calc(100vw-1rem)] min-w-[var(--anchor-width)] overflow-y-auto rounded-xl bg-background p-1.5 text-foreground shadow-xl ring-1 ring-border outline-none"
            >
              <div
                ref={list}
                id={listId}
                role="listbox"
                tabIndex={-1}
                aria-label={props['aria-label'] ?? field.current?.labels?.[0]?.textContent ?? ''}
                onKeyDown={goWithKeys}
              >
                {choices?.map(({ value, label, isDisabled }) => {
                  const isSelected = value === field.current?.value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      aria-selected={isSelected}
                      disabled={isDisabled}
                      onClick={() => choose(value)}
                      className={cn(
                        'flex min-h-11 w-full cursor-pointer items-center justify-between gap-4 rounded-control px-3 py-2 text-start text-sm outline-none hover:bg-workspace focus:bg-accent-surface focus:text-accent-foreground disabled:cursor-default disabled:opacity-50 sm:pointer-fine:min-h-9',
                        isSelected && 'font-bold',
                      )}
                    >
                      <span className="min-w-0 wrap-anywhere">{label}</span>
                      {isSelected && (
                        <Check
                          className="size-4 shrink-0 text-accent-foreground"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
