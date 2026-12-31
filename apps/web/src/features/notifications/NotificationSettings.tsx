import { type NotificationGroup, NotificationGroupSchema } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Label } from '@/components/ui/label';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Switch } from '@/components/ui/switch';
import { useNotifyError } from '@/lib/useNotifyError';
import { useNotificationSettings, useSaveNotificationSettings } from './queries';

export function NotificationSettings() {
  const { t } = useTranslation();
  const notifyError = useNotifyError();
  const { data, error } = useNotificationSettings();
  const save = useSaveNotificationSettings();
  if (!data) return <NotLoaded error={error} />;

  const muted = save.isPending ? save.variables.muted : data.muted;
  const toggle = (group: NotificationGroup, isOn: boolean) =>
    save.mutate(
      { muted: isOn ? muted.filter((entry) => entry !== group) : [...muted, group] },
      { onError: notifyError },
    );
  return (
    <div className="space-y-2">
      <ul aria-label={t('notifications.settings.title')}>
        {NotificationGroupSchema.options.map((group) => (
          <li key={group} className="flex min-h-11 items-center justify-between gap-3 px-1 py-2">
            <Label htmlFor={`notify-${group}`}>{t(`notifications.settings.groups.${group}`)}</Label>
            <Switch
              id={`notify-${group}`}
              checked={!muted.includes(group)}
              disabled={save.isPending}
              className="before:absolute before:-inset-y-2 before:inset-x-0"
              onCheckedChange={(isOn) => toggle(group, isOn)}
            />
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">{t('notifications.settings.hint')}</p>
    </div>
  );
}
