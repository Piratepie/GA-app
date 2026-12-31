import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Field } from './field';
import { Input } from './input';
import { Label } from './label';
import { Select } from './select';
import { Switch } from './switch';
import { Textarea } from './textarea';

interface Option<T extends string = string> {
  id: T;
  name: string;
}

/** The options of a fixed list, such as those of a schema, with their translated names. */
export function toOptions<T extends string>(
  values: readonly T[],
  nameOf: (value: T) => string,
): Option<T>[] {
  return values.map((id) => ({ id, name: nameOf(id) }));
}

/** The same for numbers, such as minutes. A list on the screen has only text as its value. */
export function toNumberOptions(
  values: readonly number[],
  nameOf: (value: number) => string,
): Option[] {
  return values.map((value) => ({ id: String(value), name: nameOf(value) }));
}

/** An archived item is not in the list any more, but what uses it keeps it. */
export function withCurrent(
  options: readonly Option[],
  id: string | null | undefined,
  name: string | null | undefined,
): Option[] {
  const isMissing = id && name && !options.some((option) => option.id === id);
  return isMissing ? [...options, { id, name }] : [...options];
}

interface TextValue {
  id: string;
  label: string;
  hint?: string | undefined;
  onChange: (value: string) => void;
}

/** A label and one line of text, or another kind of `Input`, such as a date. */
export function TextField({
  label,
  hint,
  onChange,
  ...props
}: TextValue & Omit<ComponentProps<typeof Input>, keyof TextValue>) {
  return (
    <Field id={props.id} label={label} {...(hint ? { hint } : {})}>
      <Input onChange={(event) => onChange(event.target.value)} {...props} />
    </Field>
  );
}

/** A label and room for more than one line. */
export function LongTextField({
  label,
  hint,
  onChange,
  ...props
}: TextValue & Omit<ComponentProps<typeof Textarea>, keyof TextValue>) {
  return (
    <Field id={props.id} label={label} {...(hint ? { hint } : {})}>
      <Textarea onChange={(event) => onChange(event.target.value)} {...props} />
    </Field>
  );
}

/** A label and a list to choose from. Its value is always one of the options. */
export function SelectField<T extends string>({
  id,
  label,
  hint,
  value,
  options,
  onChange,
  ...props
}: {
  id: string;
  label: string;
  hint?: string;
  value: T;
  options: readonly Option<NoInfer<T>>[];
  onChange: (value: T) => void;
} & Omit<ComponentProps<typeof Select>, 'id' | 'value' | 'onChange' | 'children'>) {
  return (
    <Field id={id} label={label} {...(hint ? { hint } : {})}>
      <Select
        id={id}
        value={value}
        onChange={(event) => {
          const chosen = options.find((option) => option.id === event.target.value);
          if (chosen) onChange(chosen.id);
        }}
        {...props}
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** A switch with its label, and a line of explanation if it needs one. */
export function SwitchField({
  id,
  label,
  hint,
  className,
  ...props
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
} & Omit<ComponentProps<typeof Switch>, 'id' | 'aria-describedby'>) {
  const hintId = `${id}-hint`;
  return (
    <div className={cn('flex min-h-11 items-center gap-3 sm:pointer-fine:min-h-9', className)}>
      <Switch id={id} {...props} {...(hint ? { 'aria-describedby': hintId } : {})} />
      <div className="min-w-0 space-y-0.5 wrap-anywhere">
        <Label htmlFor={id}>{label}</Label>
        {hint && (
          <p id={hintId} className="text-sm leading-5 text-muted-foreground">
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}
