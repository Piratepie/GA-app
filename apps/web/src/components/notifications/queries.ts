import type { FollowTargetType } from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { NOTIFICATIONS } from '@/lib/useUserSse';
import { notificationsGateway } from './gateway';

export const useNotifications = () =>
  useQuery({ queryKey: NOTIFICATIONS, queryFn: notificationsGateway.list });

/** Without ids, everything is read. */
export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) => notificationsGateway.markRead(ids),
    onSuccess: (list) => queryClient.setQueryData(NOTIFICATIONS, list),
  });
}

export function useFollow(type: FollowTargetType, id: string) {
  const queryClient = useQueryClient();
  const queryKey = ['follows', type, id];
  const query = useQuery({ queryKey, queryFn: () => notificationsGateway.follow({ type, id }) });
  const change = useMutation({
    mutationFn: (isFollowing: boolean) =>
      notificationsGateway.setFollowing({ type, id }, isFollowing),
    onSuccess: (result) => queryClient.setQueryData(queryKey, result),
  });
  return { isFollowing: query.data?.isFollowing, change };
}
