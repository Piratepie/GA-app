import type { AdminConfiguration } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useUpdateConfig } from '../queries';
import { SettingRow, SettingsSave } from '../SettingRows';

/** The settings say what is hidden; the switches show what is there, because that reads easier. */
const PARTS = [
  ['agenda', 'hideAgenda'],
  ['topics', 'hideQATopics'],
  ['voting', 'hideVoting'],
  ['proposals', 'hideProposals'],
  ['opportunities', 'hideOpportunities'],
  ['badges', 'hideBadges'],
  ['push', 'hidePush'],
] as const satisfies readonly [string, keyof AdminConfiguration][];

type Hidden = Pick<AdminConfiguration, (typeof PARTS)[number][1]>;

export function ModulesFeaturesTab({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const updateConfig = useUpdateConfig();
  const [changes, setChanges] = useState<Partial<Hidden>>({});
  const hidden = { ...config, ...changes };

  const save = (event: FormEvent) => {
    event.preventDefault();
    updateConfig.mutate(changes, {
      onSuccess: () => {
        setChanges({});
        notify(t('configurations.savedSuccess'), 'success');
      },
    });
  };

  return (
    <form onSubmit={save} className="space-y-3">
      <p className="max-w-prose text-sm text-muted-foreground">
        {t('configurations.modules.description')}
      </p>
      <div>
        {PARTS.map(([part, field]) => (
          <SettingRow key={part} id={`part-${part}`} label={t(`configurations.modules.${part}`)}>
            <Switch
              id={`part-${part}`}
              checked={!hidden[field]}
              onCheckedChange={(isOn) => setChanges({ ...changes, [field]: !isOn })}
            />
          </SettingRow>
        ))}
      </div>
      <SettingsSave
        dirty={Object.keys(changes).length > 0}
        saving={updateConfig.isPending}
        error={updateConfig.error}
      />
    </form>
  );
}
