import type { LiveMessageDto, TopicDto } from '@ga-app/shared';
import { Check, ThumbsUp } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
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

export function MessageCard({ topic, message }: { topic: TopicDto; message: LiveMessageDto }) {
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

  const onError = (err: Error) => notify(errorMessage(err), 'error');
  const isCompleted = message.completedAt !== null;
  const canManage = isModerator || (message.isOwn && !user?.isBanned);

  return (
    <Card className={cn('space-y-3 p-4', isCompleted && 'bg-surface')}>
      {isCompleted && (
        <Badge variant="success">
          <Check className="h-3 w-3" aria-hidden="true" />
          {t('topics.live.completed')}
        </Badge>
      )}
      {message.summary && <h3 className="font-semibold break-words">{message.summary}</h3>}
      {message.text && <p className="text-sm break-words whitespace-pre-wrap">{message.text}</p>}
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
