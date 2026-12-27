import { formatUserOrigin, type LiveMessageDto, type TopicDto } from '@ga-app/shared';
import { ArrowLeft, ThumbsUp } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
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
  usePageTitle(topic.data?.name ?? t('topics.live.projector'));
  useLiveTopicUpdates(id, topic.data?.type === 'LIVE');

  if (topic.data?.type === 'LIVE') return <Projector topic={topic.data} />;
  const isMissing = topic.error instanceof ApiError && topic.error.status === 404;
  return (
    <Screen>
      <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
        <h1 className="text-3xl font-bold">
          {topic.isLoading
            ? t('common.loading')
            : isMissing
              ? t('topics.live.notFound')
              : topic.error
                ? errorMessage(topic.error)
                : t('topics.live.notLive')}
        </h1>
        {!topic.isLoading && (
          <Link to="/topics" className="text-lg text-esn-cyan underline underline-offset-4">
            {t('topics.back')}
          </Link>
        )}
      </div>
    </Screen>
  );
}

function Screen({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col gap-8 dark bg-background p-6 text-foreground lg:p-10">
      {children}
    </main>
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
    <Screen>
      <header className="flex items-start justify-between gap-8">
        <div className="min-w-0 space-y-4">
          <h1 className="text-3xl font-bold break-words lg:text-5xl">{topic.name}</h1>
          <div className="flex flex-wrap gap-3">
            <Link
              to={`/topics/${topic.id}/live`}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-input-border px-4 text-sm font-semibold hover:bg-surface"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {t('topics.live.exit')}
            </Link>
            {topic.appreciations && (
              <Toggle
                label={t(
                  showAppreciations
                    ? 'topics.live.hideAppreciations'
                    : 'topics.live.showAppreciations',
                )}
                onClick={() => setShowAppreciations(!showAppreciations)}
              />
            )}
            <Toggle
              label={t(showCompleted ? 'topics.live.hideCompleted' : 'topics.live.showCompleted')}
              onClick={() => setShowCompleted(!showCompleted)}
            />
          </div>
        </div>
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
      </header>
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
    </Screen>
  );
}

function Toggle({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-11 cursor-pointer rounded-lg border border-input-border px-4 text-sm font-semibold hover:bg-surface"
    >
      {label}
    </button>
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
