import type { AgendaItemDto } from '@ga-app/shared';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { formatDate, formatPeriod } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { type AgendaTime, ItemState, itemMinutes, itemState } from './times';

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

/**
 * When it really was, or when it is expected now. Nothing for an item that is still to come and
 * goes as planned. `day` is the one on the screen: an item from another day says so.
 */
export function RealTime({ item, time, isCurrent, day }: ItemTimeProps & { day: string | null }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const text = realPeriod({ item, time, isCurrent }, config.timezone, day);
  if (!text) return null;
  const state = itemState(item, isCurrent);
  return state === ItemState.Done ? text : t(`agenda.times.${state}`, { time: text });
}

function realPeriod(
  { item, time, isCurrent }: ItemTimeProps,
  timeZone: string,
  day: string | null,
): string | null {
  const period = (start: string, end: string | null) =>
    formatPeriod(start, end, timeZone, isOtherDay(start, time, timeZone, day));
  switch (itemState(item, isCurrent)) {
    case ItemState.Current:
      return item.startedAt && period(item.startedAt, null);
    case ItemState.Done:
      return item.startedAt && period(item.startedAt, item.doneAt);
    case ItemState.ToCome:
      return time?.startsAt && (time.delay || !time.planned.startsAt)
        ? period(time.startsAt, time.endsAt)
        : null;
  }
}

/** With a delay an item belongs to its own day, also after midnight. */
function isOtherDay(
  start: string,
  time: AgendaTime | undefined,
  timeZone: string,
  day: string | null,
): boolean {
  return time?.delay === null && day !== null && formatDate(start, timeZone) !== day;
}

/** Such as "20 min late". */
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

/** The plan of an item beside what really happened, for who opens it. */
export function ItemTimes({ item, time, isCurrent, now }: ItemTimeProps & { now: string }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const clock = (iso: string | null | undefined) =>
    iso ? formatPeriod(iso, null, config.timezone) : '–';
  const length = (minutes: number | null) => (minutes === null ? '–' : formatDuration(minutes, t));
  const state = itemState(item, isCurrent);
  const taken = itemMinutes(item, isCurrent, now);
  const isToCome = state === ItemState.ToCome;
  const over = taken !== null && item.minutes !== null ? taken - item.minutes : 0;
  const rows = [
    { key: 'start', planned: clock(time?.planned.startsAt), real: clock(time?.startsAt) },
    {
      key: 'end',
      planned: clock(time?.planned.endsAt),
      real:
        state === ItemState.Current
          ? t('agenda.times.goingOn')
          : clock(isToCome ? time?.endsAt : item.doneAt),
    },
    {
      key: 'duration',
      planned: length(item.minutes),
      real: length(isToCome ? item.minutes : taken),
    },
  ] as const;
  return (
    <div className="space-y-2">
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-muted-foreground *:py-1.5 *:text-start *:font-semibold">
            <td />
            <th scope="col">{t('agenda.times.planned')}</th>
            <th scope="col">{t(isToCome ? 'agenda.times.expected' : 'agenda.times.real')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, planned, real }) => (
            <tr key={key} className="*:py-1.5 *:text-start">
              <th scope="row" className="font-normal text-muted-foreground">
                {t(`agenda.times.${key}`)}
              </th>
              <td>{planned}</td>
              <td className="font-semibold">{real}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {(time?.delay || over > 0) && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          {time?.delay ? <DelayBadge minutes={time.delay} /> : null}
          {over > 0 && t('agenda.times.longer', { time: formatDuration(over, t) })}
        </p>
      )}
    </div>
  );
}
