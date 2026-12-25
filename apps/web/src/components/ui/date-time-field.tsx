import { useTranslation } from 'react-i18next';
import { formatDateTime, toLocalInputValue } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { Field } from './field';
import { Input } from './input';

/**
 * Date and time in the time zone of the device, with an ISO timestamp (or `null`) as value. Somebody
 * in another time zone than the app also reads what everybody else will see.
 */
export function DateTimeField({
  id,
  label,
  hint,
  hintHasZone = false,
  value,
  onChange,
  required = false,
}: {
  id: string;
  label: string;
  hint?: string;
  /** The hint already says what the moment is in the time zone of the app. */
  hintHasZone?: boolean;
  value: string | null;
  onChange: (value: string | null) => void;
  required?: boolean;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const elsewhere = value && !hintHasZone && formatDateTime(value, config.timezone);
  const inAppZone =
    elsewhere && elsewhere !== formatDateTime(value)
      ? t('common.inTimeZone', { time: elsewhere, zone: config.timezone })
      : undefined;
  const hints = [hint, inAppZone].filter(Boolean).join(' ');
  return (
    <Field id={id} label={label} {...(hints ? { hint: hints } : {})}>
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
