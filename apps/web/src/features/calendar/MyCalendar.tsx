import { CircleCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { NotLoaded } from '@/components/ui/not-loaded';
import { useToast } from '@/components/ui/toast';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useNotifyError } from '@/lib/useNotifyError';
import { CalendarAppIcon } from './CalendarAppIcon';
import { CalendarApp, pageToAdd } from './domain/apps';
import { useStartSubscription, useStopSubscription, useSubscription } from './queries';

/**
 * For everybody: the calendar apps that can show the dates. They all read the same address, so the
 * app knows that there is one, but not which of them use it.
 */
export function MyCalendar({ onStop }: { onStop: () => void }) {
  const { t } = useTranslation();
  const { data, error } = useSubscription();
  if (!data) return <NotLoaded error={error} className="h-48" />;
  return (
    <>
      <ul className="space-y-5">
        {Object.values(CalendarApp).map((app) => (
          <li key={app} className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <CalendarAppIcon app={app} />
            <div className="min-w-0 flex-1 basis-44">
              <h3 className="font-semibold">{t(`calendar.connect.apps.${app}`)}</h3>
              {app === CalendarApp.GOOGLE && (
                <p className="text-sm text-muted-foreground">{t('calendar.connect.onComputer')}</p>
              )}
            </div>
            <ConnectButton app={app} />
          </li>
        ))}
      </ul>
      {data.address && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="flex min-w-0 flex-1 basis-44 items-start gap-1.5 text-sm">
            <CircleCheck
              className="mt-0.5 size-4 shrink-0 text-esn-green-text"
              aria-hidden="true"
            />
            {t('calendar.connect.active')}
          </p>
          <Button variant="outline" onClick={onStop}>
            {t('calendar.connect.disconnect')}
          </Button>
        </div>
      )}
    </>
  );
}

function ConnectButton({ app }: { app: CalendarApp }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const notifyError = useNotifyError();
  const start = useStartSubscription();

  const connect = async () => {
    // Opened before asking for the address, because a browser blocks a window that comes later.
    // Apple Calendar is an app of the device and needs none.
    const page = app === CalendarApp.APPLE ? null : window.open('', '_blank');
    if (page) page.opener = null;
    try {
      const { address } = await start.mutateAsync(undefined);
      if (address) (page ?? window).location.href = pageToAdd(app, address, config.appTitle);
    } catch (error) {
      page?.close();
      notifyError(error);
    }
  };

  return (
    <Button
      disabled={start.isPending}
      aria-label={t('calendar.connect.connectApp', { name: t(`calendar.connect.apps.${app}`) })}
      onClick={() => void connect()}
    >
      {t('calendar.connect.connect')}
    </Button>
  );
}

export function DisconnectDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const stop = useStopSubscription();
  return (
    <ConfirmDialog
      open
      title={t('calendar.connect.disconnectTitle')}
      description={t('calendar.connect.disconnectText')}
      confirmLabel={t('calendar.connect.disconnect')}
      destructive
      onClose={onClose}
      onConfirm={async () => {
        await stop.mutateAsync(undefined);
        notify(t('calendar.connect.disconnected'));
      }}
    />
  );
}
