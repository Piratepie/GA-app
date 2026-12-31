import type { AnswerOfPost, TopicDto } from '@ga-app/shared';
import { Ban, PartyPopper, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionBar } from '@/components/ui/action-bar';
import { cn } from '@/lib/cn';
import { useNotifyError } from '@/lib/useNotifyError';
import { ReactionButton } from '../components/ReactionButton';
import { answerRights } from '../domain/posts';
import { useReaction } from '../queries';
import { AnswerForm } from './AnswerForm';
import { DeletePostDialog, type Removal } from './DeletePostDialog';
import { PostText } from './PostText';
import type { Viewer } from './useViewer';

export function Answer({
  topic,
  answer,
  viewer,
  isLinked,
}: {
  topic: TopicDto;
  answer: AnswerOfPost;
  viewer: Viewer;
  /** Whether a link points at this answer. */
  isLinked: boolean;
}) {
  const { t } = useTranslation();
  const onError = useNotifyError();
  const reaction = useReaction(topic.id, answer.id);
  const [isEditing, setIsEditing] = useState(false);
  const [removal, setRemoval] = useState<Removal | null>(null);
  const { canChange, canBan } = answerRights(topic, answer, viewer);
  const name = t('topics.answers.by', { name: answer.author?.name });

  return (
    <article
      id={`post-${answer.id}`}
      aria-label={name}
      tabIndex={-1}
      className={cn(
        'scroll-mt-24 space-y-0.5',
        isLinked && 'ring-2 ring-primary ring-offset-8 ring-offset-background',
      )}
    >
      {isEditing && answer.parentId ? (
        <AnswerForm
          topicId={topic.id}
          questionId={answer.parentId}
          answer={answer}
          onDone={() => setIsEditing(false)}
        />
      ) : (
        <PostText
          post={answer}
          showsDate
          votes={
            <ReactionButton
              icon={PartyPopper}
              label={t('topics.clap')}
              count={answer.numOfReactions}
              active={answer.hasReacted}
              disabled={!topic.canReact || reaction.isPending}
              onToggle={(isOn) => reaction.mutate(isOn, { onError })}
              topicId={topic.id}
              postId={answer.id}
            />
          }
          actions={
            canChange && (
              <ActionBar
                isInRow
                label={name}
                more={[
                  {
                    label: t('common.edit'),
                    icon: Pencil,
                    onSelect: () => setIsEditing(true),
                  },
                  canBan && {
                    label: t('topics.live.ban'),
                    icon: Ban,
                    onSelect: () => setRemoval('ban'),
                    isDestructive: true,
                  },
                  {
                    label: t('common.delete'),
                    icon: Trash2,
                    onSelect: () => setRemoval('delete'),
                    isDestructive: true,
                  },
                ]}
              />
            )
          }
        />
      )}
      <DeletePostDialog
        topicId={topic.id}
        post={answer}
        removal={removal}
        onClose={() => setRemoval(null)}
      />
    </article>
  );
}
