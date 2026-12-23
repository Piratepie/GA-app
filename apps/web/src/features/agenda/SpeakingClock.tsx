import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

function format(seconds: number): string {
  const abs = Math.abs(seconds);
  return `${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, '0')}`;
}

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
  // The clock of a phone can be minutes off, so only the time since the last answer is ours.
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const atAnswer = Date.parse(serverNow) - Date.parse(calledAt);
    const answeredAt = performance.now();
    const update = () =>
      setElapsed(Math.max(0, Math.floor((atAnswer + performance.now() - answeredAt) / 1000)));
    update();
    const timer = setInterval(update, 500);
    return () => clearInterval(timer);
  }, [calledAt, serverNow]);

  if (limitSeconds === null) {
    return (
      <p className={cn('tabular-nums', className)}>
        {t('agenda.speakingFor', { time: format(elapsed) })}
      </p>
    );
  }
  const left = limitSeconds - elapsed;
  return (
    <p className={cn('tabular-nums', className, left < 0 && lateClassName)}>
      {t(left < 0 ? 'agenda.overTime' : 'agenda.timeLeft', { time: format(left) })}
    </p>
  );
}
