import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { InstallRow } from '@/features/install';
import { useInstallWay } from '@/lib/install';
import { isPushOn, pushSupport, switchPushOff, switchPushOn } from '@/lib/push';
import { useNotifyError } from '@/lib/useNotifyError';
import { PUSH_STATUS } from '@/lib/useUserSse';

/** Notifications on this phone or laptop while the app is closed. */
export function DeviceCard() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const notifyError = useNotifyError();
  const queryClient = useQueryClient();
  const support = pushSupport();
  const canInstall = useInstallWay() !== null;
  const { data: isOn = false } = useQuery({
    queryKey: PUSH_STATUS,
    queryFn: isPushOn,
    enabled: support === 'supported',
  });
  const change = useMutation({
    mutationFn: async (on: boolean) => {
      if (on) return switchPushOn();
      await switchPushOff();
      return false;
    },
    onSuccess: (nowOn, wanted) => {
      queryClient.setQueryData(PUSH_STATUS, nowOn);
      if (wanted && !nowOn) notify(t('notifications.device.blocked'), 'error');
    },
    onError: notifyError,
  });
  if (support === 'needs-home-screen' && canInstall) {
    return <InstallRow text={t('notifications.device.needs-home-screen')} />;
  }

  if (support !== 'supported') {
    return (
      <div className="space-y-3">
        <p className="text-sm">
          {t(`notifications.device.${support === 'unsupported' ? support : 'open-in-safari'}`)}
        </p>
        <InstallRow text={t('install.profile')} />
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex min-h-12 items-center justify-between gap-3 py-2.5">
        <div className="min-w-0">
          <Label htmlFor="notify-device">{t('notifications.device.switch')}</Label>
          <p id="notify-device-hint" className="text-sm text-muted-foreground">
            {t('notifications.device.hint')}
          </p>
        </div>
        <Switch
          id="notify-device"
          checked={change.isPending ? change.variables : isOn}
          disabled={change.isPending}
          aria-describedby="notify-device-hint"
          className="before:absolute before:-inset-y-2 before:inset-x-0"
          onCheckedChange={(on) => change.mutate(on)}
        />
      </div>
      <DetailDialog title={t('notifications.device.privacyTitle')} variant="link" className="px-0">
        <p className="text-sm text-muted-foreground">{t('notifications.device.privacy')}</p>
      </DetailDialog>
      <InstallRow text={t(isOn ? 'notifications.device.installToo' : 'install.profile')} />
    </div>
  );
}
