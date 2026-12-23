import type { LiveMessageDto, TopicDto } from '@ga-app/shared';
import { MonitorPlay } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams, useSearchParams } from 'react-router';
import { AttachmentList } from '@/components/attachments/AttachmentList';
import { FollowButton } from '@/components/notifications/FollowButton';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { RichText } from '@/components/ui/rich-text';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { LinkedDates } from '@/features/calendar';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useLiveTopicUpdates, useMessages, useTopic } from '../api';
import { TopicAdminActions } from '../components/TopicAdminActions';
import { TopicBadges } from '../components/TopicBadges';
import { goToElement } from '../links';
import { MessageCard } from './MessageCard';
import { MessageForm } from './MessageForm';
import { ReportsPanel } from './ReportsPanel';
import { type MessageOrder, sortMessages } from './sortMessages';

export function LiveTopicPage() {
  const { id = '' } = useParams();
  const errorMessage = useErrorMessage();
  const topic = useTopic(id);
  useLiveTopicUpdates(id, topic.data?.type === 'LIVE');

  if (topic.error) return <Alert variant="error">{errorMessage(topic.error)}</Alert>;
  if (!topic.data) return <Skeleton className="h-64 w-full" />;
  if (topic.data.type !== 'LIVE') return <Navigate to={`/topics/${id}/standard`} replace />;
  return <LiveTopic topic={topic.data} />;
}

function LiveTopic({ topic }: { topic: TopicDto }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const canManage = can('topics.manage');
  const { config } = usePublicConfig();
  const errorMessage = useErrorMessage();
  const [order, setOrder] = useState<MessageOrder>('newest');
  const messages = useMessages(topic.id, true);
  const linkedId = useSearchParams()[0].get('message');
  const isLoaded = messages.data !== undefined;
  const isGone = isLoaded && !messages.data.messages.some((message) => message.id === linkedId);

  useEffect(() => {
    if (isLoaded && linkedId) goToElement(document.getElementById(`message-${linkedId}`));
  }, [isLoaded, linkedId]);

  const sorted = sortMessages(messages.data?.messages ?? [], order);

  return (
    <div className="space-y-6">
      <Card className="space-y-4 p-5">
        <TopicBadges topic={topic} />
        <h1 className="text-2xl font-bold tracking-tight break-words text-foreground">
          {topic.name}
        </h1>
        {topic.shouldBeLiveAt && (
          <p className="text-sm text-muted-foreground">
            {t('topics.live.plannedFor', {
              time: formatDateTime(topic.shouldBeLiveAt, config.timezone),
            })}
          </p>
        )}
        {!topic.isDraft && <FollowButton type="topic" id={topic.id} />}
        <RichText html={topic.content} />
        {topic.attachments.length > 0 && <AttachmentList attachments={topic.attachments} />}
        {(canManage || can('topics.moderate')) && (
          <div className="space-y-2">
            <Link
              to={`/topics/${topic.id}/live/projector`}
              className={buttonVariants({ variant: 'outline' })}
            >
              <MonitorPlay className="h-4 w-4" aria-hidden="true" />
              {t('topics.live.projector')}
            </Link>
            {canManage && <TopicAdminActions topic={topic} />}
          </div>
        )}
      </Card>

      {linkedId && isGone && <Alert variant="warning">{t('topics.link.messageGone')}</Alert>}

      {can('topics.moderate') && messages.data && (
        <ReportsPanel topicId={topic.id} messages={messages.data.messages} />
      )}

      <LinkedDates type="TOPIC" id={topic.id} name={topic.name} />

      {topic.canPost ? (
        <Card className="p-5">
          <MessageForm topic={topic} />
        </Card>
      ) : (
        <Alert variant="info">
          {t(topic.isClosed ? 'topics.live.waiting' : 'topics.live.notAllowed')}
        </Alert>
      )}

      {messages.isLoading && <Skeleton className="h-40 w-full" />}
      {messages.error && <Alert variant="error">{errorMessage(messages.error)}</Alert>}
      {messages.data && (
        <>
          <div className="flex items-center justify-end gap-2">
            <Label htmlFor="message-order">{t('topics.filters.sort')}</Label>
            <Select
              id="message-order"
              className="w-auto"
              value={order}
              onChange={(event) =>
                setOrder(event.target.value === 'upvotes' ? 'upvotes' : 'newest')
              }
            >
              <option value="newest">{t('topics.questions.sort.newest')}</option>
              <option value="upvotes">{t('topics.questions.sort.upvotes')}</option>
            </Select>
          </div>
          <div className={cn('grid items-start gap-6', topic.appreciations && 'lg:grid-cols-2')}>
            <Column
              topic={topic}
              id="live-questions"
              title={t('topics.live.questions')}
              empty={t('topics.questions.empty')}
              messages={sorted.filter((message) => message.type === 'QUESTION')}
              linkedId={linkedId}
            />
            {topic.appreciations && (
              <Column
                topic={topic}
                id="live-appreciations"
                title={t('topics.live.appreciations')}
                empty={t('topics.live.noAppreciations')}
                messages={sorted.filter((message) => message.type === 'APPRECIATION')}
                linkedId={linkedId}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Column({
  topic,
  id,
  title,
  empty,
  messages,
  linkedId,
}: {
  topic: TopicDto;
  id: string;
  title: string;
  empty: string;
  messages: LiveMessageDto[];
  linkedId: string | null;
}) {
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-3">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {messages.length === 0 && <p className="text-sm text-muted-foreground">{empty}</p>}
      <ul className="space-y-3">
        {messages.map((message) => (
          <li key={message.id}>
            <MessageCard topic={topic} message={message} isLinked={message.id === linkedId} />
          </li>
        ))}
      </ul>
    </section>
  );
}
