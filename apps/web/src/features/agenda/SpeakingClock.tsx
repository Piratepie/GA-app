import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { formatClock } from '@/lib/formatClock';
import { useServerClock } from '@/lib/useServerClock';

/** Time left, or time used when there is no limit. Runs on the clock of the server. */
export function SpeakingClock({
  calledAt,
  serverNow,
  limitSeconds,
  className,
  lateClassName,
}: {
  calledAt: string;
  serverNow: string;
  limitSeconds: number | null;
  className?: string;
  lateClassName: string;
}) {
  const { t } = useTranslation();
  const now = useServerClock(serverNow);
  const elapsed = Math.max(0, Math.floor((now - Date.parse(calledAt)) / 1000));

  if (limitSeconds === null) {
    return (
      <p className={cn('tabular-nums', className)}>
        {t('agenda.speakingFor', { time: formatClock(elapsed) })}
      </p>
    );
  }
  const left = limitSeconds - elapsed;
  return (
    <p className={cn('tabular-nums', className, left < 0 && lateClassName)}>
      {t(left < 0 ? 'agenda.overTime' : 'agenda.timeLeft', { time: formatClock(left) })}
    </p>
  );
}
