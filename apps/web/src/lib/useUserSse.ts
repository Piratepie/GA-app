import { NOTIFICATION_EVENTS, NotificationEventSchema } from '@ga-app/shared';
import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useToast } from '@/components/ui/toast';
import { apiUrl } from '@/lib/basePath';
import { useAuth } from './AuthContext';
import { useEventSource } from './useEventSource';

const CONFIG: QueryKey = ['configurations'];
const ME: QueryKey = ['auth', 'me'];
const VOTING: QueryKey = ['voting'];
/** Whether this device gets notifications while the app is closed. */
export const PUSH_STATUS: QueryKey = ['push-status'];
export const NOTIFICATIONS: QueryKey = ['notifications'];

/** Which cached data each personal event makes out of date. */
const INVALIDATED_BY: Record<string, QueryKey[]> = {
  'config.updated': [CONFIG],
  'user.updated': [ME],
  'voting.session.started': [VOTING],
  'voting.session.updated': [VOTING],
  'voting.ticket.reassigned': [VOTING],
};

export function useUserSse(): void {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { notify } = useToast();

  const invalidate = (keys: QueryKey[]) => {
    for (const queryKey of keys) void queryClient.invalidateQueries({ queryKey });
  };

  /** What needs somebody now also pops up on the page they are on. */
  const showNotification = (data: unknown) => {
    invalidate([NOTIFICATIONS]);
    const { event, title } = (data ?? {}) as { event?: unknown; title?: unknown };
    const known = NotificationEventSchema.safeParse(event).data;
    if (!known || !NOTIFICATION_EVENTS[known].isUrgent) return;
    notify(`${t(`notifications.events.${known}`)}: ${String(title)}`);
  };

  useEventSource(
    isAuthenticated ? apiUrl('/sse/user') : null,
    {
      ...Object.fromEntries(
        Object.entries(INVALIDATED_BY).map(([event, keys]) => [event, () => invalidate(keys)]),
      ),
      'notification.created': showNotification,
    },
    () => invalidate([CONFIG, ME, VOTING, NOTIFICATIONS]),
  );
}
