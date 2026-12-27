import type { LiveMessageDto, TopicDto } from '@ga-app/shared';
import { Check, Flag, ThumbsUp } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useCopyLink } from '@/components/CopyLinkButton';
import { ActionBar } from '@/components/ui/action-bar';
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
  const copyLink = useCopyLink();
  const upvote = useUpvoteMessage(topic.id, message);
  const complete = useCompleteMessage(topic.id, message.id);
  const remove = useDeleteMessage(topic.id, message.id);
  const [confirming, setConfirming] = useState<'delete' | 'ban' | null>(null);

  const [isReporting, setIsReporting] = useState(false);

  const onError = (err: Error) => notify(errorMessage(err), 'error');
  const isCompleted = message.completedAt !== null;
  const canManage = isModerator || (message.isOwn && !user?.isBanned);
  const isQuestion = message.type === 'QUESTION';
  const canComplete = isQuestion && canManage && (!isCompleted || isModerator);
  const canReport = isQuestion && !isCompleted && !message.isOwn && topic.canReact;
  const report = {
    label: t(message.hasReported ? 'topics.reports.reported' : 'topics.reports.report'),
    disabled: message.hasReported,
    onSelect: () => setIsReporting(true),
  };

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
        {canComplete && (
          <Button
            variant="outline"
            disabled={complete.isPending}
            onClick={() => complete.mutate(!isCompleted, { onError })}
          >
            {t(isCompleted ? 'topics.live.undoComplete' : 'topics.live.markComplete')}
          </Button>
        )}
        {canReport && !canComplete && (
          <Button variant="ghost" disabled={message.hasReported} onClick={report.onSelect}>
            <Flag className="h-4 w-4" aria-hidden="true" />
            {report.label}
          </Button>
        )}
        <ActionBar
          isInRow
          label={message.summary ?? message.text.slice(0, 80)}
          more={[
            {
              label: t('common.link.copy'),
              onSelect: () => void copyLink(messageLink(topic.id, message.id)),
            },
            canReport && canComplete && report,
            isModerator &&
              !message.isOwn && {
                label: t('topics.live.ban'),
                onSelect: () => setConfirming('ban'),
                isDestructive: true,
              },
            canManage &&
              (isModerator || !topic.archivedAt) && {
                label: t('common.delete'),
                onSelect: () => setConfirming('delete'),
                isDestructive: true,
              },
          ]}
        />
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
