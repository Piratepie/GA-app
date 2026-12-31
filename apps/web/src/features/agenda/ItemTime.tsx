import type { AgendaItemDto } from '@ga-app/shared';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { formatDate, formatPeriod } from '@/lib/dates';
import { formatClock } from '@/lib/formatClock';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useServerClock } from '@/lib/useServerClock';
import { useServerTime } from './serverTime';
import { type AgendaTime, itemClock } from './times';

interface ItemTimeProps {
  item: AgendaItemDto;
  time: AgendaTime | undefined;
  isCurrent: boolean;
}

/** Such as "1 h 20 min". */
function formatDuration(minutes: number, t: TFunction): string {
  const hours = Math.floor(minutes / 60);
  return [
    hours > 0 && t('agenda.delay.hours', { hours }),
    (minutes % 60 > 0 || hours === 0) && t('agenda.delay.minutes', { minutes: minutes % 60 }),
  ]
    .filter(Boolean)
    .join(' ');
}

/** What the chair planned: from when until when, or only how long. */
export function PlannedTime({ item, time }: Omit<ItemTimeProps, 'isCurrent'>) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { startsAt = null, endsAt = null } = time?.planned ?? {};
  if (startsAt) return formatPeriod(startsAt, endsAt, config.timezone);
  return item.minutes === null ? null : formatDuration(item.minutes, t);
}

/** When it started, or when it is expected to. An item taken up on another day keeps its planned time. */
export function StartTime({ time, day }: { time: AgendaTime | undefined; day: string | null }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const start = time?.startsAt;
  if (!start) return null;
  const isOtherDay =
    time.delay === null && day !== null && formatDate(start, config.timezone) !== day;
  return (
    <>
      <Label>{t('agenda.times.start')}</Label>
      {formatPeriod((isOtherDay && time.planned.startsAt) || start, null, config.timezone)}
    </>
  );
}

/** The name of the column, which a screen reader does not get from the table. */
function Label({ children }: { children: string }) {
  return <span className="sr-only">{children}: </span>;
}

/** Time taken / time planned (difference), in seconds. The same wherever an item or its topic is shown. */
export function TimeTaken({ taken, planned, difference }: ReturnType<typeof itemClock>) {
  const { t } = useTranslation();
  return (
    <>
      <span className="font-semibold">
        {formatClock(taken)}
        {planned !== null && ` / ${formatClock(planned)}`}
      </span>
      {difference !== null && (
        <span className={cn('font-semibold', difference > 0 ? 'text-danger' : 'text-success')}>
          (
          {t(difference > 0 ? 'agenda.delay.late' : 'agenda.delay.early', {
            time: formatClock(difference),
          })}
          )
        </span>
      )}
    </>
  );
}

/** How long an item takes: against the plan once it started, and before that only the plan. */
export function ItemDuration(props: Omit<ItemTimeProps, 'time'>) {
  const { t } = useTranslation();
  if (props.item.minutes === null && !props.item.startedAt) return null;
  return (
    <>
      <Label>{t('agenda.times.duration')}</Label>
      <Duration {...props} />
    </>
  );
}

function Duration({ item, isCurrent }: Omit<ItemTimeProps, 'time'>) {
  const { t } = useTranslation();
  const { startedAt, doneAt, minutes } = item;
  if (isCurrent && startedAt) return <RunningTime startedAt={startedAt} minutes={minutes} />;
  if (startedAt && doneAt) {
    const clock = itemClock(startedAt, minutes, Date.parse(doneAt));
    // Somebody only ticked it off, so nobody knows how long it took.
    if (clock.taken >= 60) return <TimeTaken {...clock} />;
  }
  return minutes === null ? null : (
    <span className="text-muted-foreground">{formatDuration(minutes, t)}</span>
  );
}

function RunningTime({ startedAt, minutes }: { startedAt: string; minutes: number | null }) {
  const { now, receivedAt } = useServerTime();
  return <TimeTaken {...itemClock(startedAt, minutes, useServerClock(now, receivedAt))} />;
}

/** Such as "+20 min" when it is late, and "-15 min" when it is early. */
export function DelayBadge({ minutes }: { minutes: number }) {
  const { t } = useTranslation();
  if (minutes === 0) return <Badge variant="success">{t('agenda.delay.none')}</Badge>;
  return (
    <Badge variant={minutes > 0 ? 'warning' : 'success'} className="tabular-nums">
      {t(minutes > 0 ? 'agenda.delay.late' : 'agenda.delay.early', {
        time: formatDuration(Math.abs(minutes), t),
      })}
    </Badge>
  );
}
