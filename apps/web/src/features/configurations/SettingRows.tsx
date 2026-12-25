import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';

/** Settings that belong together: a title above one frame with a line between the rows. */
export function SettingGroup({
  title,
  text,
  children,
}: {
  title: string;
  text?: string;
  children: ReactNode;
}) {
  return (
    <fieldset>
      <legend>
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      </legend>
      {text && <p className="max-w-2xl text-sm text-muted-foreground">{text}</p>}
      <Card className="mt-3 divide-y divide-border">{children}</Card>
    </fieldset>
  );
}

/** What the setting does on the left, and its value on the right. */
export function SettingRow({
  id,
  label,
  hint,
  isWide = false,
  children,
}: {
  /** The id of the control. */
  id: string;
  label: string;
  hint?: string;
  /** For text and long choices, which go below the label on a phone. */
  isWide?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={
        isWide
          ? 'flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6'
          : 'flex items-center justify-between gap-4 px-4 py-3'
      }
    >
      <div className="min-w-0 space-y-0.5">
        <Label htmlFor={id} className="font-semibold">
          {label}
        </Label>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      <div className={isWide ? 'shrink-0 sm:w-72' : 'flex w-20 shrink-0 justify-end'}>
        {children}
      </div>
    </div>
  );
}
