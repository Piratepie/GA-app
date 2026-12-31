import type { AuthUser, BadgeDto, UserBadgeDto } from '@ga-app/shared';
import { apiGet, apiPut } from '@/lib/api';

export const profileGateway = {
  myBadges: () => apiGet<{ badges: UserBadgeDto[] }>('/users/me/badges'),
  allBadges: () => apiGet<{ badges: BadgeDto[] }>('/badges'),
  /** Asking for a badge is what marks it as seen. */
  openBadge: (badgeId: string) =>
    apiGet<UserBadgeDto>(`/users/me/badges/${encodeURIComponent(badgeId)}`),
  setEmailNotifications: (emailNotificationsEnabled: boolean) =>
    apiPut<AuthUser>('/users/me/preferences', { emailNotificationsEnabled }),
};
