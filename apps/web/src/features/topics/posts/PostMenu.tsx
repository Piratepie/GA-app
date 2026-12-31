import type { PostDto, TopicDto } from '@ga-app/shared';
import { Ban, CheckCheck, Copy, Pencil, Presentation, Trash2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionBar } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { useNotifyError } from '@/lib/useNotifyError';
import { postRights } from '../domain/posts';
import { usePostStep } from '../queries';
import { DeletePostDialog, type Removal } from './DeletePostDialog';
import { MarkDuplicateDialog } from './MarkDuplicateDialog';
import { PostForm } from './PostForm';
import type { Viewer } from './useViewer';

/** What somebody can do with a question or an appreciation, depending on whose it is. */
export function PostMenu({
  topic,
  post,
  viewer,
}: {
  topic: TopicDto;
  post: PostDto;
  viewer: Viewer;
}) {
  const { t } = useTranslation();
  const onError = useNotifyError();
  const step = usePostStep(topic.id, post.id);
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [isMarking, setIsMarking] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const isCompleted = post.completedAt !== null;
  const { isManager } = viewer;
  const { canAnswer: _hasItsOwnButton, ...rights } = postRights(topic, post, viewer);
  const { canEdit, canComplete, canDiscuss, canBan, canDelete } = rights;
  const { canMarkDuplicate, canUnmarkDuplicate } = rights;
  // Without rights a row has no menu at all.
  if (!Object.values(rights).some(Boolean)) return null;
  const completeLabel = t(isCompleted ? 'topics.live.undoComplete' : 'topics.live.markComplete');
  const discussLabel = t(post.isDiscussed ? 'topics.live.stopDiscussing' : 'topics.live.discuss');
  const duplicate = (canMarkDuplicate || canUnmarkDuplicate) && {
    label: t(canUnmarkDuplicate ? 'topics.duplicates.unmark' : 'topics.duplicates.mark'),
    icon: Copy,
    disabled: step.isPending,
    onSelect: () =>
      canUnmarkDuplicate ? step.mutate('undo-duplicate', { onError }) : setIsMarking(true),
  };

  const completeAction = {
    disabled: step.isPending,
    onSelect: () => step.mutate(isCompleted ? 'undo-complete' : 'mark-complete', { onError }),
  };
  // Who runs the topic has a button for the next step: first in front of the room, then done.
  const nextIsDone = canDiscuss && post.isDiscussed;

  return (
    <>
      <ActionBar
        isInRow
        label={post.summary ?? post.text.slice(0, 80)}
        more={[
          canComplete &&
            !nextIsDone && {
              label: completeLabel,
              icon: isCompleted ? Undo2 : CheckCheck,
              ...completeAction,
            },
          canDiscuss &&
            post.isDiscussed && {
              label: discussLabel,
              icon: Presentation,
              disabled: step.isPending,
              onSelect: () => step.mutate('stop-discussing', { onError }),
            },
          isManager && duplicate,
          canEdit && {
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
          canDelete && {
            label: t('common.delete'),
            icon: Trash2,
            onSelect: () => setRemoval('delete'),
            isDestructive: true,
          },
        ]}
      >
        {/* The one thing a scrutineer does here. Who manages the topic has it in the menu. */}
        {!isManager && duplicate && (
          <Button
            size="sm"
            variant="outline"
            disabled={duplicate.disabled}
            onClick={duplicate.onSelect}
          >
            <Copy className="size-4" aria-hidden="true" />
            {duplicate.label}
          </Button>
        )}
        {canDiscuss && !post.isDiscussed && (
          <Button
            size="icon"
            variant="ghost"
            aria-label={discussLabel}
            title={discussLabel}
            disabled={step.isPending}
            onClick={() => step.mutate('discuss', { onError })}
          >
            <Presentation className="size-5" aria-hidden="true" />
          </Button>
        )}
        {nextIsDone && (
          <Button
            size="icon"
            variant="ghost"
            aria-label={completeLabel}
            title={completeLabel}
            disabled={completeAction.disabled}
            onClick={completeAction.onSelect}
          >
            <CheckCheck className="size-5" aria-hidden="true" />
          </Button>
        )}
      </ActionBar>
      {isMarking && (
        <MarkDuplicateDialog topicId={topic.id} post={post} onClose={() => setIsMarking(false)} />
      )}
      {isEditing && (
        <PostForm
          topic={topic}
          kind="QUESTION"
          question={post}
          onDone={() => setIsEditing(false)}
        />
      )}
      <DeletePostDialog
        topicId={topic.id}
        post={post}
        removal={removal}
        onClose={() => setRemoval(null)}
      />
    </>
  );
}
