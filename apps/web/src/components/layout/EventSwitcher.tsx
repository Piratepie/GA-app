import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { withCurrent } from '@/components/ui/fields';
import { Select } from '@/components/ui/select';
import { useEventOptions } from '@/lib/useEventOptions';

/** Below the title of a page about one assembly: which one it is, and the way to another. */
export function EventSwitcher({
  event,
}: {
  event: { id: string; name: string } | null | undefined;
}) {
  const { t } = useTranslation();
  const [, setParams] = useSearchParams();
  const events = useEventOptions();
  if (!event) return null;
  const options = withCurrent(events, event.id, event.name);
  if (options.length === 1) {
    return event.name;
  }
  return (
    <Select
      aria-label={t('agenda.event')}
      className="w-auto max-w-full min-w-0 sm:max-w-72"
      value={event.id}
      onChange={(change) => setParams({ event: change.target.value }, { replace: true })}
    >
      {options.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </Select>
  );
}
