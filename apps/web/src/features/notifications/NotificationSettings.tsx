import {
  type NotificationGroup,
  NotificationGroupSchema,
  type NotificationSettingsDto,
} from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { apiGet, apiPut } from '@/lib/api';
import { useErrorMessage } from '@/lib/useErrorMessage';

const KEY = ['notification-settings'];
const PATH = '/notifications/settings';

export function NotificationSettings() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: KEY,
    queryFn: () => apiGet<NotificationSettingsDto>(PATH),
  });
  const save = useMutation({
    mutationFn: (settings: NotificationSettingsDto) =>
      apiPut<NotificationSettingsDto>(PATH, settings),
    onSuccess: (settings) => queryClient.setQueryData(KEY, settings),
    onError: (err) => notify(errorMessage(err), 'error'),
  });
  if (!data) return null;

  const muted = save.isPending ? save.variables.muted : data.muted;
  const toggle = (group: NotificationGroup, isOn: boolean) =>
    save.mutate({
      muted: isOn ? muted.filter((entry) => entry !== group) : [...muted, group],
    });
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('notifications.settings.title')}</CardTitle>
        <CardDescription>{t('notifications.settings.hint')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-1">
        {NotificationGroupSchema.options.map((group) => (
          <div key={group} className="flex min-h-11 items-center gap-3">
            <Switch
              id={`notify-${group}`}
              checked={!muted.includes(group)}
              disabled={save.isPending}
              onCheckedChange={(isOn) => toggle(group, isOn)}
            />
            <Label htmlFor={`notify-${group}`}>{t(`notifications.settings.groups.${group}`)}</Label>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
