import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { cn } from '@/lib/cn';
import { useNotifications } from './api';

const MAX_SHOWN = 99;

/** The bell at the top of every page. */
export function NotificationsLink() {
  const { t } = useTranslation();
  const count = useNotifications().data?.unreadCount ?? 0;
  const label = t('notifications.open', { count });
  return (
    <NavLink
      to="/notifications"
      title={label}
      aria-label={label}
      className={({ isActive }) =>
        cn(
          'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-surface',
          isActive && 'ring-2 ring-primary ring-inset',
        )
      }
    >
      <Bell className="h-5 w-5" aria-hidden="true" />
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute top-0.5 right-0.5 min-w-5 rounded-full bg-destructive px-1 text-center text-[11px] leading-5 font-bold text-destructive-foreground"
        >
          {count > MAX_SHOWN ? `${MAX_SHOWN}+` : count}
        </span>
      )}
    </NavLink>
  );
}
