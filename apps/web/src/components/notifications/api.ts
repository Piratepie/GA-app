import type { FollowDto, FollowTargetType, NotificationListDto } from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { NOTIFICATIONS } from '@/lib/useUserSse';

export function useNotifications() {
  return useQuery({
    queryKey: NOTIFICATIONS,
    queryFn: () => apiGet<NotificationListDto>('/notifications'),
  });
}

/** Without ids, everything is read. */
export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) => apiPost<NotificationListDto>('/notifications/read', { ids }),
    onSuccess: (list) => queryClient.setQueryData(NOTIFICATIONS, list),
  });
}

export function useFollow(type: FollowTargetType, id: string) {
  const queryClient = useQueryClient();
  const queryKey = ['follows', type, id];
  const path = `/notifications/follows/${type}/${id}`;
  const query = useQuery({ queryKey, queryFn: () => apiGet<FollowDto>(path) });
  const change = useMutation({
    mutationFn: (follow: boolean) =>
      follow ? apiPut<FollowDto>(path, {}) : apiDelete<FollowDto>(path),
    onSuccess: (result) => queryClient.setQueryData(queryKey, result),
  });
  return { isFollowing: query.data?.isFollowing, change };
}
