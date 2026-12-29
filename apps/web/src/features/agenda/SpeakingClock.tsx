import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { formatClock } from '@/lib/formatClock';
import { useServerClock } from '@/lib/useServerClock';
import { useServerTime } from './serverTime';

/** Time left, or time used when there is no limit. Runs on the clock of the server. */
export function SpeakingClock({
  startedAt,
  limitSeconds,
  className,
}: {
  startedAt: string;
  limitSeconds: number | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const { now, receivedAt } = useServerTime();
  const elapsed = Math.max(
    0,
    Math.floor((useServerClock(now, receivedAt) - Date.parse(startedAt)) / 1000),
  );
  const left = limitSeconds === null ? null : limitSeconds - elapsed;
  const isLate = left !== null && left < 0;
  return (
    <p className={cn('text-xl font-bold tabular-nums', className, isLate && 'text-danger')}>
      {left === null
        ? t('agenda.speakingFor', { time: formatClock(elapsed) })
        : t(isLate ? 'agenda.overTime' : 'agenda.timeLeft', { time: formatClock(left) })}
    </p>
  );
}
