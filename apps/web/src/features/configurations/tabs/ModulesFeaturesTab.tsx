import type { AdminConfiguration } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { toUpdateConfigurationPayload, useUpdateConfig } from '../api';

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
      onSuccess: () => notify(t('configurations.savedSuccess'), 'success'),
    });
  };

  return (
    <Card>
      <form onSubmit={save}>
        <CardContent className="pt-5">
          <p className="text-sm text-muted-foreground">{t('configurations.modules.description')}</p>
          <ul className="mt-2 divide-y divide-border">
            {PARTS.map(([part, field]) => (
              <li key={part} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <label htmlFor={`part-${part}`} className="block cursor-pointer font-semibold">
                    {t(`configurations.modules.${part}`)}
                  </label>
                  <p id={`part-${part}-text`} className="text-sm text-muted-foreground">
                    {t(`configurations.modules.${part}Text`)}
                  </p>
                </div>
                <Switch
                  id={`part-${part}`}
                  checked={!hidden[field]}
                  onCheckedChange={(isOn) => setChanges({ ...changes, [field]: !isOn })}
                  aria-label={t(`configurations.modules.${part}`)}
                />
              </li>
            ))}
          </ul>
          {updateConfig.error && <Alert variant="error">{errorMessage(updateConfig.error)}</Alert>}
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={updateConfig.isPending}>
            {updateConfig.isPending ? t('common.saving') : t('common.save')}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
