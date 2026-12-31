import type { NotificationDto } from '@ga-app/shared';
import {
  Database,
  FilePenLine,
  ListOrdered,
  type LucideIcon,
  MessageSquareText,
  Mic,
  Users,
  Vote,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { useMarkRead, useNotifications } from '@/components/notifications/queries';
import { Button } from '@/components/ui/button';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/cn';
import { formatFullDay, formatTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { DeviceCard } from './DeviceCard';
import { NotificationSettings } from './NotificationSettings';

export function NotificationsPage() {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { data, error } = useNotifications();
  const markRead = useMarkRead();
  const unread = data?.unreadCount ?? 0;
  const days = byDay(data?.notifications ?? [], config.timezone);
  return (
    <Page>
      <PageHeader
        title={t('notifications.title')}
        intro={
          <span role="status">
            {data &&
              (unread ? t('notifications.unread', { count: unread }) : t('notifications.caughtUp'))}
          </span>
        }
        actions={
          <>
            {unread > 0 && (
              <Button
                variant="outline"
                disabled={markRead.isPending}
                onClick={() => markRead.mutate(undefined)}
              >
                {t('notifications.markAllRead')}
              </Button>
            )}
            <NotificationPreferences />
          </>
        }
      />
      <ErrorAlert error={error} />
      <ErrorAlert error={markRead.error} />
      {!data && !error && <Skeleton className="h-48 w-full" />}
      {data?.notifications.length === 0 && <EmptyState>{t('notifications.empty')}</EmptyState>}
      {days.map(({ day, notifications }) => (
        <Section key={day} title={day}>
          <ul>
            {notifications.map((notification) => (
              <li key={notification.id}>
                <NotificationLine
                  notification={notification}
                  onOpen={() => {
                    if (!notification.isRead) markRead.mutate([notification.id]);
                  }}
                />
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </Page>
  );
}

/** They arrive with the newest first, and the days keep that order. */
function byDay(notifications: readonly NotificationDto[], timeZone: string) {
  const days = new Map<string, NotificationDto[]>();
  for (const notification of notifications) {
    const day = formatFullDay(notification.createdAt, timeZone);
    days.set(day, [...(days.get(day) ?? []), notification]);
  }
  return [...days].map(([day, entries]) => ({ day, notifications: entries }));
}

function NotificationPreferences() {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const [tab, setTab] = useState('device');

  return (
    <DetailDialog title={t('notifications.settings.dialogTitle')}>
      {config.hidePush ? (
        <NotificationSettings />
      ) : (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="grid grid-cols-2 gap-1">
            <TabsTrigger value="device" className="min-w-0 px-1 wrap-anywhere">
              {t('notifications.device.title')}
            </TabsTrigger>
            <TabsTrigger value="receive" className="min-w-0 px-1 wrap-anywhere">
              {t('notifications.settings.title')}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="device" keepMounted className="pt-3">
            <DeviceCard />
          </TabsContent>
          <TabsContent value="receive" keepMounted className="pt-3">
            <NotificationSettings />
          </TabsContent>
        </Tabs>
      )}
    </DetailDialog>
  );
}

/** What a notification is about: the first word of its event. */
const ICONS = {
  agenda: ListOrdered,
  voting: Vote,
  speaking: Mic,
  proposal: FilePenLine,
  topic: MessageSquareText,
  delegation: Users,
  data: Database,
} as const satisfies Record<EventSubject, LucideIcon>;
type EventSubject = NotificationDto['event'] extends `${infer Subject}.${string}` ? Subject : never;

const subjectOf = (event: NotificationDto['event']) => event.split('.')[0] as EventSubject;

/** What happened, to what, and at what time. What is new is bold with a dot, like an e-mail. */
function NotificationLine({
  notification,
  onOpen,
}: {
  notification: NotificationDto;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { event, title, path, count, isRead, createdAt } = notification;
  const Icon = ICONS[subjectOf(event)];
  return (
    <Link
      to={path}
      onClick={onOpen}
      className="-mx-3 flex min-h-12 items-center gap-4 rounded-control px-3 py-2 hover:bg-workspace"
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative flex size-9 shrink-0 items-center justify-center rounded-full',
          isRead
            ? 'bg-workspace text-muted-foreground'
            : 'bg-accent-surface text-accent-foreground',
        )}
      >
        <Icon className="size-4" />
        {!isRead && (
          <span className="absolute end-0 top-0 size-2.5 rounded-full bg-esn-pink ring-2 ring-background" />
        )}
      </span>
      <span className="min-w-0 flex-1 wrap-anywhere">
        <span className={isRead ? '' : 'font-semibold'}>
          {t(`notifications.events.${event}`, { count })}
        </span>
        {title && <span className="text-muted-foreground"> · {title}</span>}
        {!isRead && <span className="sr-only"> ({t('notifications.new')})</span>}
      </span>
      <time dateTime={createdAt} className="shrink-0 text-sm text-muted-foreground tabular-nums">
        {formatTime(createdAt, config.timezone)}
      </time>
    </Link>
  );
}
