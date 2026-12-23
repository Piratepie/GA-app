import type { LiveMessageDto, TopicDto } from '@ga-app/shared';
import { Check, Flag, ThumbsUp } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CopyLinkButton } from '@/components/CopyLinkButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useCompleteMessage, useDeleteMessage, useUpvoteMessage } from '../api';
import { AuthorLine } from '../components/AuthorLine';
import { ReactionButton } from '../components/ReactionButton';
import { messageLink, questionLink } from '../links';
import { ReportAnsweredDialog } from './ReportAnsweredDialog';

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
  const { user, can } = useAuth();
  const isModerator = can('topics.moderate');
  const { config } = usePublicConfig();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const upvote = useUpvoteMessage(topic.id, message);
  const complete = useCompleteMessage(topic.id, message.id);
  const remove = useDeleteMessage(topic.id, message.id);
  const [confirming, setConfirming] = useState<'delete' | 'ban' | null>(null);

  const [isReporting, setIsReporting] = useState(false);

  const onError = (err: Error) => notify(errorMessage(err), 'error');
  const isCompleted = message.completedAt !== null;
  const canManage = isModerator || (message.isOwn && !user?.isBanned);

  return (
    <Card
      id={`message-${message.id}`}
      tabIndex={-1}
      className={cn(
        'scroll-mt-24 space-y-3 p-4',
        isCompleted && 'bg-surface',
        isLinked && 'ring-2 ring-primary',
      )}
    >
      {isCompleted && (
        <Badge variant="success">
          <Check className="h-3 w-3" aria-hidden="true" />
          {t('topics.live.completed')}
        </Badge>
      )}
      {message.summary && <h3 className="font-semibold break-words">{message.summary}</h3>}
      {message.text && <p className="text-base break-words whitespace-pre-wrap">{message.text}</p>}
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
      {message.author ? (
        <AuthorLine author={message.author} date={message.createdAt} />
      ) : (
        <p className="text-xs text-muted-foreground">
          {t('topics.live.anonymousAuthor')},{' '}
          <time dateTime={message.createdAt}>
            {formatDateTime(message.createdAt, config.timezone)}
          </time>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <ReactionButton
          icon={ThumbsUp}
          label={t('topics.upvote')}
          count={message.numOfUpvotes}
          active={message.hasUpvoted}
          disabled={!topic.canReact || upvote.isPending}
          onToggle={(active) => upvote.mutate(active, { onError })}
          topicId={topic.id}
          reactorsPath={`messages/${message.id}/upvotes`}
        />
        <CopyLinkButton
          path={messageLink(topic.id, message.id)}
          to={message.summary ?? message.text.slice(0, 80)}
        />
        {message.type === 'QUESTION' && !isCompleted && !message.isOwn && topic.canReact && (
          <Button
            variant="ghost"
            disabled={message.hasReported}
            onClick={() => setIsReporting(true)}
          >
            <Flag className="h-4 w-4" aria-hidden="true" />
            {t(message.hasReported ? 'topics.reports.reported' : 'topics.reports.report')}
          </Button>
        )}
        {message.type === 'QUESTION' && canManage && (!isCompleted || isModerator) && (
          <Button
            variant="outline"
            disabled={complete.isPending}
            onClick={() => complete.mutate(!isCompleted, { onError })}
          >
            {t(isCompleted ? 'topics.live.undoComplete' : 'topics.live.markComplete')}
          </Button>
        )}
        {canManage && (isModerator || !topic.archivedAt) && (
          <Button variant="ghost" onClick={() => setConfirming('delete')}>
            {t('common.delete')}
          </Button>
        )}
        {isModerator && !message.isOwn && (
          <Button variant="ghost" onClick={() => setConfirming('ban')}>
            {t('topics.live.ban')}
          </Button>
        )}
      </div>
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
    </Card>
  );
}
