import type { PostDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useDeletePost } from '../queries';

export type Removal = 'delete' | 'ban';

/** Asks before somebody deletes a post, and says so when its author is blocked with it. */
export function DeletePostDialog({
  topicId,
  post,
  removal,
  onClose,
}: {
  topicId: string;
  post: Pick<PostDto, 'id' | 'kind'>;
  /** Nothing while nobody asked for it. */
  removal: Removal | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const remove = useDeletePost(topicId, post.id);
  const isBan = removal === 'ban';
  return (
    <ConfirmDialog
      open={removal !== null}
      title={t(isBan ? 'topics.live.banTitle' : `topics.deleteTitle.${post.kind}`)}
      {...(isBan && { description: t('topics.live.banText') })}
      confirmLabel={t(isBan ? 'topics.live.ban' : 'common.delete')}
      destructive
      onClose={onClose}
      onConfirm={() => remove.mutateAsync({ ban: isBan })}
    />
  );
}
