import {
  formatUserOrigin,
  type LiveMessageDto,
  LiveMessageType,
  type TopicDto,
} from '@ga-app/shared';
import { CheckCheck, Heart, ThumbsUp } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useCopyLink } from '@/components/CopyLinkButton';
import { ActionBar } from '@/components/ui/action-bar';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useNotifyError } from '@/lib/useNotifyError';
import { ReactionButton } from '../components/ReactionButton';
import { messageLink, questionLink } from '../domain/links';
import { messageRights } from '../domain/messages';
import { useCompleteMessage, useDeleteMessage, useUpvoteMessage } from '../queries';
import { ReportAnsweredDialog } from './ReportAnsweredDialog';

/** One message: who wrote it and the votes, then what it says. Your own has a blue edge. */
export function MessageCard({
  topic,
  message,
  isLinked,
}: {
  topic: TopicDto;
  message: LiveMessageDto;
  /** Whether a link points at this message. */
  isLinked: boolean;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const origin = message.author && formatUserOrigin(message.author, config.usersOriginDisplay);
  const onError = useNotifyError();
  const upvote = useUpvoteMessage(topic.id, message);
  const isCompleted = message.completedAt !== null;

  return (
    <article
      id={`message-${message.id}`}
      tabIndex={-1}
      className={cn(
        'scroll-mt-24 space-y-1.5 pt-2.5 pb-1',
        message.isOwn && 'border-s-4 border-s-primary ps-3',
        isCompleted && 'text-muted-foreground',
        isLinked && 'ring-2 ring-primary ring-offset-8 ring-offset-background',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="flex min-w-0 flex-1 basis-40 items-center gap-2 wrap-anywhere">
          {isCompleted && (
            <>
              <CheckCheck className="size-5 shrink-0" aria-hidden="true" />
              <span className="sr-only">{t('topics.live.completed')}</span>
            </>
          )}
          {message.author ? (
            <span className="min-w-0">
              <b>{message.author.name}</b>
              {origin && ` - ${origin}`}
            </span>
          ) : (
            <i>{t('topics.live.anonymousAuthor')}</i>
          )}
        </p>
        <div className="flex shrink-0 items-center gap-1">
          <ReactionButton
            icon={message.type === LiveMessageType.QUESTION ? ThumbsUp : Heart}
            label={t('topics.upvote')}
            count={message.numOfUpvotes}
            active={message.hasUpvoted}
            disabled={!topic.canReact || upvote.isPending}
            onToggle={(active) => upvote.mutate(active, { onError })}
            target={{ topicId: topic.id, type: 'message', id: message.id }}
          />
          <MessageMenu topic={topic} message={message} />
        </div>
      </div>
      {message.summary && <h3 className="text-lg wrap-anywhere">{message.summary}</h3>}
      {message.text && <p className="wrap-anywhere whitespace-pre-wrap">{message.text}</p>}
      {message.answeredIn && (
        <p className="text-sm break-words">
          {t('topics.reports.answeredIn')}{' '}
          <Link
            to={questionLink(message.answeredIn.topic.id, message.answeredIn.id)}
            className="inline-flex min-h-11 items-center font-medium text-esn-cyan-text underline underline-offset-4"
          >
            <span className="min-w-0 break-words">{message.answeredIn.summary}</span>
          </Link>
        </p>
      )}
    </article>
  );
}

/** What somebody can do with a message, depending on their rights and on whose it is. */
function MessageMenu({ topic, message }: { topic: TopicDto; message: LiveMessageDto }) {
  const { t } = useTranslation();
  const { user, can } = useAuth();
  const onError = useNotifyError();
  const copyLink = useCopyLink();
  const complete = useCompleteMessage(topic.id, message.id);
  const remove = useDeleteMessage(topic.id, message.id);
  const [confirming, setConfirming] = useState<'delete' | 'ban' | null>(null);
  const [isReporting, setIsReporting] = useState(false);
  const isCompleted = message.completedAt !== null;
  const { canComplete, canReport, canBan, canDelete } = messageRights(topic, message, {
    isModerator: can('topics.moderate'),
    isBanned: user?.isBanned ?? false,
  });
  const report = {
    label: t(message.hasReported ? 'topics.reports.reported' : 'topics.reports.report'),
    disabled: message.hasReported,
    onSelect: () => setIsReporting(true),
  };

  return (
    <>
      <ActionBar
        isInRow
        label={message.summary ?? message.text.slice(0, 80)}
        more={[
          canReport && report,
          canComplete && {
            label: t(isCompleted ? 'topics.live.undoComplete' : 'topics.live.markComplete'),
            disabled: complete.isPending,
            onSelect: () => complete.mutate(!isCompleted, { onError }),
          },
          {
            label: t('common.link.copy'),
            onSelect: () => void copyLink(messageLink(topic.id, message.id)),
          },
          canBan && {
            label: t('topics.live.ban'),
            onSelect: () => setConfirming('ban'),
            isDestructive: true,
          },
          canDelete && {
            label: t('common.delete'),
            onSelect: () => setConfirming('delete'),
            isDestructive: true,
          },
        ]}
      />
      {isReporting && (
        <ReportAnsweredDialog
          topicId={topic.id}
          message={message}
          onClose={() => setIsReporting(false)}
        />
      )}
      <ConfirmDialog
        open={confirming !== null}
        title={t(confirming === 'ban' ? 'topics.live.banTitle' : 'topics.live.deleteTitle')}
        {...(confirming === 'ban' ? { description: t('topics.live.banText') } : {})}
        confirmLabel={t(confirming === 'ban' ? 'topics.live.ban' : 'common.delete')}
        destructive
        onClose={() => setConfirming(null)}
        onConfirm={() => remove.mutateAsync({ ban: confirming === 'ban' })}
      />
    </>
  );
}
