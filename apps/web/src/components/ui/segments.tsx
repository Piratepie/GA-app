import type { LucideIcon } from 'lucide-react';
import { Button } from './button';

/** A few ways to look at the same thing, next to each other. */
export function Segments<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { id: T; label: string; icon?: LucideIcon; count?: number }[];
  onChange: (id: T) => void;
}) {
  return (
    <fieldset
      aria-label={label}
      className="flex w-fit max-w-full overflow-x-auto rounded-control border border-border bg-workspace p-0.5"
    >
      {options.map(({ id, label: name, icon: Icon, count }) => (
        <Button
          key={id}
          variant="ghost"
          size="sm"
          aria-pressed={value === id}
          className="aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs"
          onClick={() => onChange(id)}
        >
          {Icon && <Icon className="size-4" aria-hidden="true" />}
          {name}
          {count !== undefined && <span className="font-normal tabular-nums">{count}</span>}
        </Button>
      ))}
    </fieldset>
  );
}
