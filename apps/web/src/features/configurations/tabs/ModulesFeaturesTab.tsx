import type { AdminConfiguration } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { toUpdateConfigurationPayload, useUpdateConfig } from '../api';
import { SettingRow } from '../SettingRows';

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
  const errorMessage = useErrorMessage();
  const updateConfig = useUpdateConfig();
  const [changes, setChanges] = useState<Partial<Hidden>>({});
  const hidden = { ...config, ...changes };

  const save = (event: FormEvent) => {
    event.preventDefault();
    updateConfig.mutate(toUpdateConfigurationPayload(config, changes), {
      onSuccess: () => {
        setChanges({});
        notify(t('configurations.savedSuccess'), 'success');
      },
    });
  };

  return (
    <form onSubmit={save} className="space-y-6">
      <p className="max-w-2xl text-sm text-muted-foreground">
        {t('configurations.modules.description')}
      </p>
      <Card className="divide-y divide-border">
        {PARTS.map(([part, field]) => (
          <SettingRow
            key={part}
            id={`part-${part}`}
            label={t(`configurations.modules.${part}`)}
            hint={t(`configurations.modules.${part}Text`)}
          >
            <Switch
              id={`part-${part}`}
              checked={!hidden[field]}
              onCheckedChange={(isOn) => setChanges({ ...changes, [field]: !isOn })}
            />
          </SettingRow>
        ))}
      </Card>
      {updateConfig.error && <Alert variant="error">{errorMessage(updateConfig.error)}</Alert>}
      <Button type="submit" disabled={updateConfig.isPending}>
        {updateConfig.isPending ? t('common.saving') : t('common.save')}
      </Button>
    </form>
  );
}
