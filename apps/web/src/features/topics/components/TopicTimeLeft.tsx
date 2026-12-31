import type { TopicDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { formatClock } from '@/lib/formatClock';
import { useServerClock } from '@/lib/useServerClock';
import { isTopicOpen } from '../domain/topic';

/** Longer than this nobody counts in minutes, and the date next to the status says enough. */
const COUNTDOWN_SECONDS = 3 * 60 * 60;

/** How long people can still ask, or how long the assembly is over time. Nothing without an end. */
export function TopicTimeLeft({
  topic,
  receivedAt,
  className,
}: {
  topic: TopicDto;
  /** When the topic arrived from the server (`dataUpdatedAt`). */
  receivedAt: number;
  className?: string;
}) {
  const { t } = useTranslation();
  const now = useServerClock(topic.now, receivedAt);
  if (!topic.endsAt || !isTopicOpen(topic)) return null;
  const left = Math.floor((Date.parse(topic.endsAt) - now) / 1000);
  if (Math.abs(left) > COUNTDOWN_SECONDS) return null;
  return (
    <p className={cn('font-bold tabular-nums', className, left < 0 && 'text-danger')}>
      {t(left < 0 ? 'agenda.overTime' : 'agenda.timeLeft', { time: formatClock(left) })}
    </p>
  );
}
