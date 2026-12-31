import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { useNotifications } from './queries';

const MAX_SHOWN = 99;

/** Opens the inbox from the app's account controls. */
export function NotificationsLink() {
  const { t } = useTranslation();
  const count = useNotifications().data?.unreadCount ?? 0;
  const label = t('notifications.open', { count });
  return (
    <NavLink
      to="/notifications"
      title={label}
      aria-label={label}
      className="relative flex size-11 shrink-0 items-center justify-center rounded-control hover:bg-rail-active aria-[current=page]:bg-rail-active"
    >
      <Bell className="h-5 w-5" aria-hidden="true" />
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute top-0.5 right-0.5 min-w-5 rounded-full bg-destructive px-1 text-center text-xs leading-5 font-bold text-destructive-foreground"
        >
          {count > MAX_SHOWN ? `${MAX_SHOWN}+` : count}
        </span>
      )}
    </NavLink>
  );
}
