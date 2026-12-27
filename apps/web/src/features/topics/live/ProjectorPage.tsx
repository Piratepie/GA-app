import { formatUserOrigin, type LiveMessageDto, type TopicDto } from '@ga-app/shared';
import { ThumbsUp } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ProjectorFrame, ProjectorMessage } from '@/components/layout/ProjectorFrame';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { BASE_PATH } from '@/lib/basePath';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { usePageTitle } from '@/lib/usePageTitle';
import { useLiveTopicUpdates, useMessages, useTopic } from '../api';
import { sortMessages } from './sortMessages';

/** Full-screen live wall for the plenary: large text, no controls that change anything. */
export function ProjectorPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const topic = useTopic(id);
  usePageTitle(topic.data?.name ?? t('nav.topics'));
  useLiveTopicUpdates(id, topic.data?.type === 'LIVE');

  if (topic.data?.type === 'LIVE') return <Projector topic={topic.data} />;
  const isMissing = topic.error instanceof ApiError && topic.error.status === 404;
  return (
    <ProjectorFrame eventName={topic.data?.event.name} onClose="/topics">
      <ProjectorMessage>
        {topic.isLoading
          ? t('common.loading')
          : isMissing
            ? t('topics.live.notFound')
            : topic.error
              ? errorMessage(topic.error)
              : t('topics.live.notLive')}
      </ProjectorMessage>
    </ProjectorFrame>
  );
}

function Projector({ topic }: { topic: TopicDto }) {
  const { t } = useTranslation();
  const [showAppreciations, setShowAppreciations] = useState(true);
  const [showCompleted, setShowCompleted] = useState(true);
  const { data } = useMessages(topic.id, true);
  const messages = sortMessages(data?.messages ?? [], 'upvotes').filter(
    (message) => showCompleted || message.completedAt === null,
  );
  const withAppreciations = topic.appreciations && showAppreciations;

  return (
    <ProjectorFrame
      eventName={topic.event.name}
      onClose={`/topics/${topic.id}/live`}
      actions={
        <>
          {topic.appreciations && (
            <Button variant="outline" onClick={() => setShowAppreciations(!showAppreciations)}>
              {t(
                showAppreciations
                  ? 'topics.live.hideAppreciations'
                  : 'topics.live.showAppreciations',
              )}
            </Button>
          )}
          <Button variant="outline" onClick={() => setShowCompleted(!showCompleted)}>
            {t(showCompleted ? 'topics.live.hideCompleted' : 'topics.live.showCompleted')}
          </Button>
        </>
      }
    >
      <div className="flex items-start justify-between gap-8">
        <h1 className="min-w-0 text-3xl font-bold break-words lg:text-5xl">{topic.name}</h1>
        <figure className="shrink-0 space-y-2 text-center">
          <div className="rounded-xl bg-white p-3" data-testid="projector-qr">
            <QRCodeSVG
              value={`${window.location.origin}${BASE_PATH}/topics/${topic.id}/live`}
              size={208}
              title={t('topics.live.qrTitle')}
            />
          </div>
          <figcaption className="text-lg text-muted-foreground lg:text-2xl">
            {t('topics.live.scan')}
          </figcaption>
        </figure>
      </div>
      <div className={cn('grid flex-1 items-start gap-8', withAppreciations && 'grid-cols-2')}>
        <Column
          title={t('topics.live.questions')}
          messages={messages.filter((message) => message.type === 'QUESTION')}
        />
        {withAppreciations && (
          <Column
            title={t('topics.live.appreciations')}
            messages={messages.filter((message) => message.type === 'APPRECIATION')}
          />
        )}
      </div>
    </ProjectorFrame>
  );
}

function Column({ title, messages }: { title: string; messages: LiveMessageDto[] }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  return (
    <section className="min-w-0 space-y-4">
      <h2 className="text-2xl font-semibold text-esn-cyan">{title}</h2>
      <ul className="space-y-4">
        {messages.map((message) => (
          <li
            key={message.id}
            className={cn(
              'flex justify-between gap-6 rounded-xl border p-5',
              message.completedAt
                ? 'border-border bg-background text-muted-foreground'
                : 'border-border bg-surface',
            )}
          >
            <div className="min-w-0 space-y-2">
              <p className="text-xl font-semibold break-words lg:text-3xl">
                {message.summary ?? message.text}
              </p>
              {message.summary && message.text && (
                <p className="line-clamp-4 break-words text-muted-foreground lg:text-2xl">
                  {message.text}
                </p>
              )}
              <p className="text-base text-muted-foreground lg:text-2xl">
                {message.author
                  ? [
                      message.author.name,
                      formatUserOrigin(message.author, config.usersOriginDisplay),
                    ]
                      .filter(Boolean)
                      .join(', ')
                  : t('topics.live.anonymousAuthor')}
                {message.completedAt && ` (${t('topics.live.completed')})`}
              </p>
            </div>
            <p className="flex shrink-0 items-start gap-2 text-xl font-bold tabular-nums lg:text-3xl">
              <ThumbsUp className="mt-1 h-6 w-6" aria-hidden="true" />
              <span>
                {message.numOfUpvotes}
                <span className="sr-only"> {t('topics.live.upvotesLabel')}</span>
              </span>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
