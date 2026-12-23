import { toLocalInputValue } from '@/lib/dates';
import { Field } from './field';
import { Input } from './input';

/** Date and time in the time zone of the device, with an ISO timestamp (or `null`) as value. */
export function DateTimeField({
  id,
  label,
  hint,
  value,
  onChange,
  required = false,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string | null;
  onChange: (value: string | null) => void;
  required?: boolean;
}) {
  return (
    <Field id={id} label={label} {...(hint ? { hint } : {})}>
      <Input
        id={id}
        type="datetime-local"
        required={required}
        value={value ? toLocalInputValue(new Date(value)) : ''}
        onChange={(event) =>
          onChange(event.target.value ? new Date(event.target.value).toISOString() : null)
        }
      />
    </Field>
  );
}
