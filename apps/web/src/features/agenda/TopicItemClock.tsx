import type { AgendaDto, AgendaItemDto } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { useServerClock } from '@/lib/useServerClock';
import { TimeTaken } from './ItemTime';
import { useAgenda } from './queries';
import { itemClock } from './times';

/**
 * While the assembly deals with a topic: which item of the agenda that is, how long it takes
 * already, how long it was planned, and the difference. Else `fallback`.
 */
export function TopicItemClock({
  eventId,
  topicId,
  fallback,
  className,
}: {
  eventId: string;
  topicId: string;
  fallback: ReactNode;
  className?: string;
}) {
  const { data: agenda, dataUpdatedAt } = useAgenda(eventId, true);
  const index = agenda?.items.findIndex(
    ({ id, topic }) => id === agenda.currentItemId && topic?.id === topicId,
  );
  const item = agenda?.items[index ?? -1];
  if (!agenda || index === undefined || !item?.startedAt) return fallback;
  return (
    <Clock
      agenda={agenda}
      receivedAt={dataUpdatedAt}
      item={item}
      startedAt={item.startedAt}
      number={index + 1}
      className={className}
    />
  );
}

function Clock({
  agenda,
  receivedAt,
  item,
  startedAt,
  number,
  className,
}: {
  agenda: AgendaDto;
  receivedAt: number;
  item: AgendaItemDto;
  startedAt: string;
  number: number;
  className: string | undefined;
}) {
  const { t } = useTranslation();
  const now = useServerClock(agenda.now, receivedAt);
  return (
    <p
      className={cn('flex flex-wrap items-baseline gap-x-3 tabular-nums', className)}
      data-testid="topic-item-clock"
    >
      <span className="text-muted-foreground">{t('agenda.clock.number', { number })}</span>
      <TimeTaken {...itemClock(startedAt, item.minutes, now)} />
    </p>
  );
}
