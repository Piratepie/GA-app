import type { FollowDto, FollowTargetType, NotificationListDto } from '@ga-app/shared';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';

interface FollowTarget {
  type: FollowTargetType;
  id: string;
}

const follows = ({ type, id }: FollowTarget) => `/notifications/follows/${type}/${id}`;

export const notificationsGateway = {
  list: () => apiGet<NotificationListDto>('/notifications'),
  /** Without ids, everything is read. */
  markRead: (ids?: string[]) => apiPost<NotificationListDto>('/notifications/read', { ids }),
  follow: (target: FollowTarget) => apiGet<FollowDto>(follows(target)),
  setFollowing: (target: FollowTarget, isFollowing: boolean) =>
    isFollowing ? apiPut<FollowDto>(follows(target), {}) : apiDelete<FollowDto>(follows(target)),
};
