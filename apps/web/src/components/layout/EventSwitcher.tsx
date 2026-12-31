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
  const [params, setParams] = useSearchParams();
  const events = useEventOptions();
  if (!event) return null;
  // The page stays as it is, but an open item belongs to the event it came from.
  const switchTo = (eventId: string) => {
    const next = new URLSearchParams({ event: eventId });
    for (const key of ['tab', 'view']) {
      const value = params.get(key);
      if (value) next.set(key, value);
    }
    setParams(next, { replace: true });
  };
  const options = withCurrent(events, event.id, event.name);
  if (options.length === 1) {
    return event.name;
  }
  return (
    <Select
      aria-label={t('agenda.event')}
      className="w-auto max-w-full min-w-0 sm:max-w-72"
      value={event.id}
      onChange={(change) => switchTo(change.target.value)}
    >
      {options.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </Select>
  );
}
