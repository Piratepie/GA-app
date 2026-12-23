import { useTranslation } from 'react-i18next';
import { DateTimeField } from '@/components/ui/date-time-field';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { formatDateTime } from '@/lib/dates';
import { useEventOptions } from '@/lib/useEventOptions';

/** What an item already has, so that an archived event stays selectable. */
type CurrentEvent = { eventId: string | null; eventName: string | null } | undefined;

export function EventField({
  id,
  value,
  current,
  onChange,
}: {
  id: string;
  value: string | null;
  current: CurrentEvent;
  onChange: (eventId: string | null) => void;
}) {
  const { t } = useTranslation();
  const events = useEventOptions();
  const isListed = events.some((event) => event.id === current?.eventId);
  return (
    <Field id={id} label={t('dashboard.event')}>
      <Select
        id={id}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value || null)}
      >
        <option value="">{t('dashboard.noEvent')}</option>
        {current?.eventId && !isListed && (
          <option value={current.eventId}>{current.eventName}</option>
        )}
        {events.map((event) => (
          <option key={event.id} value={event.id}>
            {event.name}
          </option>
        ))}
      </Select>
    </Field>
  );
}

export function NotifyField({
  id,
  value,
  notifiedAt,
  onChange,
}: {
  id: string;
  value: string | null;
  notifiedAt: string | null;
  onChange: (at: string | null) => void;
}) {
  const { t } = useTranslation();
  return (
    <DateTimeField
      id={id}
      label={t('dashboard.notifyAt')}
      hint={
        notifiedAt
          ? t('dashboard.notified', { time: formatDateTime(notifiedAt) })
          : t('dashboard.notifyHint')
      }
      value={value}
      onChange={onChange}
    />
  );
}
