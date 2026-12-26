import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { InstallRow } from '@/features/install';
import { useInstallWay } from '@/lib/install';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { isPushOn, pushSupport, switchPushOff, switchPushOn } from '@/lib/push';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { PUSH_STATUS } from '@/lib/useUserSse';

/** Notifications on this phone or laptop while the app is closed. */
export function DeviceCard() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const { config } = usePublicConfig();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const support = pushSupport();
  const canInstall = useInstallWay() !== null;
  const { data: isOn = false } = useQuery({
    queryKey: PUSH_STATUS,
    queryFn: isPushOn,
    enabled: support === 'supported' && !config.hidePush,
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
    onError: (err) => notify(errorMessage(err), 'error'),
  });
  if (config.hidePush) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('notifications.device.title')}</CardTitle>
        <CardDescription>{t('notifications.device.hint')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {support === 'supported' ? (
          <>
            <div className="flex min-h-11 items-center gap-3">
              <Switch
                id="notify-device"
                checked={change.isPending ? change.variables : isOn}
                disabled={change.isPending}
                onCheckedChange={(on) => change.mutate(on)}
              />
              <Label htmlFor="notify-device">{t('notifications.device.switch')}</Label>
            </div>
            <p className="text-xs text-muted-foreground">{t('notifications.device.privacy')}</p>
            {isOn && <InstallRow text={t('notifications.device.installToo')} />}
          </>
        ) : support === 'needs-home-screen' && canInstall ? (
          <InstallRow text={t('notifications.device.needs-home-screen')} />
        ) : (
          <p className="text-sm">
            {t(`notifications.device.${support === 'unsupported' ? support : 'open-in-safari'}`)}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
