import {
  formatUserOrigin,
  type LiveMessageDto,
  LiveMessageType,
  type TopicDto,
  TopicType,
} from '@ga-app/shared';
import { Heart, type LucideIcon, Mic, ThumbsUp } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { JoinCode } from '@/components/JoinCode';
import { ProjectorFrame, ProjectorMessage } from '@/components/layout/ProjectorFrame';
import { Button } from '@/components/ui/button';
import { MovingList } from '@/components/ui/moving-list';
import { ApiError } from '@/lib/apiError';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { usePageTitle } from '@/lib/usePageTitle';
import { sortMessages } from '../domain/messages';
import { useLiveTopicUpdates, useMessages, useTopic } from '../queries';

/** Full-screen live wall for the plenary: large text, no controls that change anything. */
export function ProjectorPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const topic = useTopic(id);
  usePageTitle(topic.data?.name ?? t('nav.topics'));

  if (topic.data?.type === TopicType.LIVE) return <Projector topic={topic.data} />;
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
  useLiveTopicUpdates(topic.id);
  const { data } = useMessages(topic.id);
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
      <div className="grid flex-1 items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,1fr)_12rem]">
        <div className="min-w-0 space-y-8">
          <h1 className="text-3xl font-bold break-words lg:text-5xl">{topic.name}</h1>
          <div
            className={cn(
              'grid items-start gap-x-16 gap-y-8',
              withAppreciations && 'lg:grid-cols-2',
            )}
          >
            <Column
              title={t('topics.live.lists.QUESTION')}
              icon={Mic}
              voteIcon={ThumbsUp}
              empty={t('topics.live.empty.QUESTION')}
              messages={messages.filter((message) => message.type === LiveMessageType.QUESTION)}
            />
            {withAppreciations && (
              <Column
                title={t('topics.live.lists.APPRECIATION')}
                icon={Heart}
                voteIcon={Heart}
                empty={t('topics.live.empty.APPRECIATION')}
                messages={messages.filter(
                  (message) => message.type === LiveMessageType.APPRECIATION,
                )}
              />
            )}
          </div>
        </div>
        {/* Stays on the screen when the list is long, because people join all the time. */}
        <JoinCode
          path={`/topics/${topic.id}/live`}
          caption={t('topics.live.scan')}
          className="w-56 text-2xl lg:sticky lg:top-8 lg:w-full"
        />
      </div>
    </ProjectorFrame>
  );
}

function Column({
  title,
  icon: Icon,
  voteIcon: VoteIcon,
  empty,
  messages,
}: {
  title: string;
  icon: LucideIcon;
  voteIcon: LucideIcon;
  empty: string;
  messages: LiveMessageDto[];
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  return (
    <section className="min-w-0 space-y-3">
      <h2 className="flex items-center justify-between gap-3 text-2xl font-semibold lg:text-3xl">
        {title}
        <Icon className="size-8" aria-hidden="true" />
      </h2>
      {messages.length === 0 && <p className="text-2xl text-muted-foreground">{empty}</p>}
      <MovingList className="space-y-3 empty:hidden">
        {messages.map((message) => (
          <li
            key={message.id}
            data-row={message.id}
            className={cn('space-y-2', message.completedAt && 'text-muted-foreground')}
          >
            <div className="flex items-start justify-between gap-4 text-lg lg:text-2xl">
              <p className="min-w-0 wrap-anywhere">
                {message.author ? (
                  <>
                    <b>{message.author.name}</b>
                    {` - ${formatUserOrigin(message.author, config.usersOriginDisplay) ?? ''}`.replace(
                      / - $/,
                      '',
                    )}
                  </>
                ) : (
                  <i>{t('topics.live.anonymousAuthor')}</i>
                )}
                {message.completedAt && ` (${t('topics.live.completed')})`}
              </p>
              <p
                className={cn(
                  'flex shrink-0 items-center gap-2 font-bold tabular-nums',
                  message.type === LiveMessageType.QUESTION ? 'text-success' : 'text-esn-pink-text',
                )}
              >
                <VoteIcon className="size-6" aria-hidden="true" />
                <span>
                  {message.numOfUpvotes}
                  <span className="sr-only"> {t('topics.live.upvotesLabel')}</span>
                </span>
              </p>
            </div>
            <p className="text-xl leading-snug font-semibold break-words lg:text-3xl">
              {message.summary ?? message.text}
            </p>
            {message.summary && message.text && (
              <p className="line-clamp-4 break-words lg:text-2xl">{message.text}</p>
            )}
          </li>
        ))}
      </MovingList>
    </section>
  );
}
