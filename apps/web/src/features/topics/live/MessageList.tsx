import type { LiveMessageDto, LiveMessageType, TopicDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Label } from '@/components/ui/label';
import { MovingList } from '@/components/ui/moving-list';
import { Select } from '@/components/ui/select';
import { type MessageOrder, sortMessages } from '../domain/messages';
import { MessageCard } from './MessageCard';

export function MessageList({
  topic,
  type,
  messages,
  linkedId,
}: {
  topic: TopicDto;
  type: LiveMessageType;
  messages: LiveMessageDto[];
  linkedId: string | null;
}) {
  const { t } = useTranslation();
  const [order, setOrder] = useState<MessageOrder>('newest');
  const [showsCompleted, setShowsCompleted] = useState(topic.archivedAt !== null);
  const shown = sortMessages(messages, order).filter(
    ({ id, completedAt }) => showsCompleted || completedAt === null || id === linkedId,
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
        <label className="flex min-h-11 cursor-pointer items-center gap-2 sm:pointer-fine:min-h-9">
          <input
            type="checkbox"
            className="size-5 accent-primary"
            checked={showsCompleted}
            onChange={(event) => setShowsCompleted(event.target.checked)}
          />
          {t('topics.live.showCompleted')}
        </label>
        <div className="flex items-center gap-2">
          <Label htmlFor={`order-${type}`} className="font-normal max-sm:sr-only">
            {t('topics.filters.sort')}
          </Label>
          <Select
            id={`order-${type}`}
            className="w-auto max-w-full"
            value={order}
            onChange={(event) => setOrder(event.target.value === 'upvotes' ? 'upvotes' : 'newest')}
          >
            <option value="newest">{t('topics.questions.sort.newest')}</option>
            <option value="upvotes">{t('topics.questions.sort.upvotes')}</option>
          </Select>
          <b className="min-w-6 text-end text-base tabular-nums">{shown.length}</b>
        </div>
      </div>
      {shown.length === 0 && (
        <p className="py-6 text-center text-muted-foreground">{t(`topics.live.empty.${type}`)}</p>
      )}
      <MovingList className="space-y-3 empty:hidden">
        {shown.map((message) => (
          <li key={message.id} data-row={message.id}>
            <MessageCard topic={topic} message={message} isLinked={message.id === linkedId} />
          </li>
        ))}
      </MovingList>
    </div>
  );
}
