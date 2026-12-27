import type { NotificationDto } from '@ga-app/shared';
import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { useMarkRead, useNotifications } from '@/components/notifications/api';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { DeviceCard } from './DeviceCard';
import { NotificationSettings } from './NotificationSettings';

export function NotificationsPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { data, error } = useNotifications();
  const markRead = useMarkRead();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={t('notifications.title')}
        actions={
          data &&
          data.unreadCount > 0 && (
            <Button
              variant="outline"
              disabled={markRead.isPending}
              onClick={() => markRead.mutate(undefined)}
            >
              {t('notifications.markAllRead')}
            </Button>
          )
        }
      />
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {!data && !error && <Skeleton className="h-64 w-full" />}
      {data?.notifications.length === 0 && (
        <EmptyState icon={Bell}>{t('notifications.empty')}</EmptyState>
      )}
      {data && data.notifications.length > 0 && (
        <ul className="space-y-2">
          {data.notifications.map((notification) => (
            <li key={notification.id}>
              <NotificationCard
                notification={notification}
                onOpen={() => {
                  if (!notification.isRead) markRead.mutate([notification.id]);
                }}
              />
            </li>
          ))}
        </ul>
      )}
      <DeviceCard />
      <NotificationSettings />
    </div>
  );
}

function NotificationCard({
  notification,
  onOpen,
}: {
  notification: NotificationDto;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { event, title, path, count, isRead, createdAt } = notification;
  return (
    <Card className={cn('p-0', !isRead && 'border-l-4 border-l-primary')}>
      <Link to={path} onClick={onOpen} className="block space-y-1 rounded-lg p-4 hover:bg-surface">
        <span className="flex flex-wrap items-center gap-2">
          <span className={cn('text-sm', !isRead && 'font-semibold')}>
            {t(`notifications.events.${event}`, { count })}
          </span>
          {!isRead && <Badge>{t('notifications.new')}</Badge>}
        </span>
        <span className="block font-medium break-words">{title}</span>
        <span className="block text-xs text-muted-foreground">
          {formatDateTime(createdAt, config.timezone)}
        </span>
      </Link>
    </Card>
  );
}
