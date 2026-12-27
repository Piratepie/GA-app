import type { FollowTargetType } from '@ga-app/shared';
import { BellPlus, BellRing } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useFollow } from './api';

/** For any page about something in `FollowTargetTypeSchema`. Show it only once that is published. */
export function FollowButton({ type, id }: { type: FollowTargetType; id: string }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const { isFollowing = false, change } = useFollow(type, id);
  const Icon = isFollowing ? BellRing : BellPlus;
  return (
    <Button
      variant={isFollowing ? 'secondary' : 'outline'}
      title={t('notifications.followHint')}
      disabled={change.isPending}
      onClick={() =>
        change.mutate(!isFollowing, { onError: (err) => notify(errorMessage(err), 'error') })
      }
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      {t(isFollowing ? 'notifications.following' : 'notifications.follow')}
    </Button>
  );
}
