import type { AdminConfiguration } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from '@/components/ui/field';
import { TextField } from '@/components/ui/fields';
import { NotLoaded } from '@/components/ui/not-loaded';
import { useToast } from '@/components/ui/toast';
import { getSupportedTimezones } from '@/lib/timezones';
import { useAdminConfig, useUpdateConfig } from './queries';
import { SearchableSettingChoice } from './SettingChoice';
import { SettingsSave } from './SettingRows';

type Defaults = Pick<AdminConfiguration, 'appTitle' | 'timezone' | 'supportEmail'>;

export function QuickSettings() {
  const { t } = useTranslation();
  const { data, error } = useAdminConfig();
  return (
    <section aria-labelledby="settings-defaults" className="min-w-0 space-y-3">
      <h2 id="settings-defaults" className="sr-only">
        {t('configurations.defaults')}
      </h2>
      {data ? <DefaultsForm config={data} /> : <NotLoaded error={error} className="h-28" />}
    </section>
  );
}

function DefaultsForm({ config }: { config: Defaults }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const update = useUpdateConfig();
  const [timezones] = useState(getSupportedTimezones);
  const [changes, setChanges] = useState<Partial<Defaults>>({});
  const change = <K extends keyof Defaults>(key: K, value: Defaults[K]) => {
    setChanges((previous) => {
      const next = { ...previous };
      if (value === config[key]) delete next[key];
      else next[key] = value;
      return next;
    });
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!Object.keys(changes).length || update.isPending) return;
    update.mutate(changes, {
      onSuccess: () => {
        setChanges({});
        notify(t('configurations.savedSuccess'), 'success');
      },
    });
  };

  return (
    <form className="space-y-3" onSubmit={save}>
      <fieldset
        disabled={update.isPending}
        className="grid min-w-0 gap-2 sm:grid-cols-2 sm:gap-x-5 sm:gap-y-4"
      >
        <div className="sm:col-span-2">
          <TextField
            id="defaults-name"
            label={t('configurations.general.appTitle')}
            required
            pattern={'.*\\S.*'}
            maxLength={120}
            value={changes.appTitle ?? config.appTitle}
            onChange={(value) => change('appTitle', value)}
          />
        </div>
        <Field id="defaults-zone" label={t('configurations.general.timezone')}>
          <SearchableSettingChoice
            id="defaults-zone"
            value={changes.timezone ?? config.timezone}
            options={
              timezones.includes(config.timezone) ? timezones : [config.timezone, ...timezones]
            }
            onChange={(zone) => change('timezone', zone)}
          />
        </Field>
        <TextField
          id="defaults-contact"
          label={t('configurations.general.supportEmail')}
          type="email"
          value={changes.supportEmail ?? config.supportEmail}
          onChange={(value) => change('supportEmail', value)}
        />
      </fieldset>
      <SettingsSave
        dirty={Object.keys(changes).length > 0}
        saving={update.isPending}
        error={update.error}
      />
    </form>
  );
}
