import type { AgendaDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Steps } from '@/components/ui/steps';
import { formatDate, formatPeriod, formatWeekday } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { programmePosition } from './domain/position';
import { agendaTimes, ItemState, itemState } from './times';

const AFTER = 3;

/** Where the assembly is: the item before, the current one and the next three, and when they start. */
export function Programme({ agenda }: { agenda: AgendaDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { items, currentItemId } = agenda;
  if (items.length === 0) return null;
  const times = agendaTimes(agenda);
  const { current, next } = programmePosition(agenda);
  const here = items.findIndex((item) => item === (current ?? next));
  // After the last item there is only what was done.
  const at = here === -1 ? items.length : here;
  const start = Math.max(0, at - 1);

  const today = formatDate(agenda.now, config.timezone);
  // The day in short, because five items stand beside each other.
  const clock = (from: string, until: string | null = null) => {
    const time = formatPeriod(from, until, config.timezone);
    const isToday = formatDate(from, config.timezone) === today;
    return isToday ? time : `${formatWeekday(from, config.timezone)}, ${time}`;
  };
  const steps = items.slice(start, at + AFTER + 1).map((item, index) => {
    const position = start + index;
    const startsAt = times[position]?.startsAt;
    const state = itemState(item, item.id === currentItemId);
    const isDone = state === ItemState.Done;
    return {
      id: item.id,
      title: item.title,
      isDone,
      isExtra: item !== current && item !== next,
      detail:
        startsAt &&
        (isDone
          ? item.startedAt && clock(item.startedAt, item.doneAt)
          : t(`agenda.times.${state}`, { time: clock(startsAt) })),
    };
  });
  return (
    <section aria-label={t('agenda.programme')}>
      <Steps steps={steps} currentId={currentItemId} start={start + 1} isRow />
    </section>
  );
}
