import type { NotificationSettingsDto } from '@ga-app/shared';
import { apiGet, apiPut } from '@/lib/api';

const SETTINGS = '/notifications/settings';

export const notificationSettingsGateway = {
  get: () => apiGet<NotificationSettingsDto>(SETTINGS),
  save: (settings: NotificationSettingsDto) => apiPut<NotificationSettingsDto>(SETTINGS, settings),
};
