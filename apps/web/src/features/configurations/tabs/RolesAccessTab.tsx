import type { AdminConfiguration, ListChange } from '@ga-app/shared';
import { type ComponentProps, type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormTabs } from '@/components/ui/form-tabs';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useAttempt } from '@/lib/useAttempt';
import { ChipListEditor } from '../ChipListEditor';
import { changeOf, NO_CHANGE, withChange } from '../domain/listChange';
import { useConfigUsers, useUpdateConfig } from '../queries';
import { SettingGroup, SettingRow, SettingsSave } from '../SettingRows';

type ListName =
  | 'administrators'
  | 'dashboardManagers'
  | 'opportunitiesManagers'
  | 'bannedUsers'
  | 'allowedCountries'
  | 'allowedSections';

type ListProps = (
  name: ListName,
) => Pick<ComponentProps<typeof ChipListEditor>, 'label' | 'items' | 'onChange'>;

export function RolesAccessTab({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const updateConfig = useUpdateConfig();

  // Only what somebody changed here, so that a ban or a new administrator from somebody else stays.
  const [listChanges, setListChanges] = useState<Partial<Record<ListName, ListChange>>>({});
  const [teamSwitch, setTeamSwitch] = useState<boolean>();
  const gaCtAreAdministrators = teamSwitch ?? config.gaCtAreAdministrators;
  const dirty =
    Object.values(listChanges).some((change) => change.add.length || change.remove.length) ||
    (teamSwitch !== undefined && teamSwitch !== config.gaCtAreAdministrators);
  const { isBusy, error, attempt } = useAttempt();
  const [confirmingOpenLogin, setConfirmingOpenLogin] = useState(false);

  const listProps: ListProps = (name) => ({
    label: t(`configurations.access.${name}`),
    items: withChange(config[name], listChanges[name] ?? NO_CHANGE),
    onChange: (edited: string[]) =>
      setListChanges((prev) => ({ ...prev, [name]: changeOf(config[name], edited) })),
  });

  const limits = [...listProps('allowedCountries').items, ...listProps('allowedSections').items];
  const opensLogin =
    limits.length === 0 && config.allowedCountries.length + config.allowedSections.length > 0;

  const save = (openLoginConfirmed?: true) =>
    attempt(async () => {
      await updateConfig.mutateAsync({
        ...listChanges,
        gaCtAreAdministrators: teamSwitch,
        openLoginConfirmed,
      });
      setListChanges({});
      setTeamSwitch(undefined);
      notify(t('configurations.savedSuccess'), 'success');
    });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!dirty) return;
    if (opensLogin) setConfirmingOpenLogin(true);
    else void save();
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl space-y-3">
      <FormTabs
        sections={[
          {
            id: 'access',
            label: t('configurations.access.signInTab'),
            content: (
              <>
                <p className="text-sm text-muted-foreground">
                  {t('configurations.access.signInText')}
                </p>
                <div className="grid gap-3 md:grid-cols-2">
                  <ChipListEditor
                    {...listProps('allowedCountries')}
                    placeholder={t('configurations.access.allowedCountriesPlaceholder')}
                  />
                  <ChipListEditor
                    {...listProps('allowedSections')}
                    placeholder={t('configurations.access.allowedSectionsPlaceholder')}
                  />
                </div>
              </>
            ),
          },
          {
            id: 'assignments',
            label: t('configurations.access.assignmentsTab'),
            content: (
              <Assignments
                config={config}
                listProps={listProps}
                gaCtAreAdministrators={gaCtAreAdministrators}
                onChangeTeam={setTeamSwitch}
              />
            ),
          },
        ]}
      />

      <ConfirmDialog
        open={confirmingOpenLogin}
        title={t('configurations.access.openLoginTitle')}
        description={t('configurations.access.openLoginText')}
        confirmLabel={t('configurations.setup.confirmLogin')}
        destructive
        onConfirm={() => save(true)}
        onClose={() => setConfirmingOpenLogin(false)}
      />
      <SettingsSave dirty={dirty} saving={isBusy} error={error} />
    </form>
  );
}

/** Who runs the app, and who cannot take part any more. */
function Assignments({
  config,
  listProps,
  gaCtAreAdministrators,
  onChangeTeam,
}: {
  config: AdminConfiguration;
  listProps: ListProps;
  gaCtAreAdministrators: boolean;
  onChangeTeam: (areAdministrators: boolean) => void;
}) {
  const { t } = useTranslation();
  const suggestions = useConfigUsers('').data?.users ?? [];
  return (
    <>
      <ChipListEditor
        {...listProps('bannedUsers')}
        placeholder={t('configurations.access.addUserPlaceholder')}
        suggestions={suggestions}
        normalizeLowercase
      />
      <SettingGroup title={t('configurations.access.managersTitle')}>
        <SettingRow
          id="ga-ct-administrators"
          label={t('configurations.access.gaCtAdministrators')}
          hint={t('configurations.access.gaCtAdministratorsHint')}
        >
          <Switch
            id="ga-ct-administrators"
            checked={gaCtAreAdministrators}
            onCheckedChange={onChangeTeam}
          />
        </SettingRow>
        <div className="grid gap-6 pt-4 md:grid-cols-2">
          {gaCtAreAdministrators && config.teamAdministrators.length > 0 && (
            <p className="text-sm md:col-span-2">
              {t('configurations.access.teamAdministrators', {
                names: config.teamAdministrators.join(', '),
              })}
            </p>
          )}
          <ChipListEditor
            {...listProps('administrators')}
            placeholder={t('configurations.access.addUserPlaceholder')}
            minItems={1}
            minItemsHint={t('configurations.access.atLeastOneAdminError')}
            suggestions={suggestions}
            normalizeLowercase
          />
          {(['dashboardManagers', 'opportunitiesManagers'] as const).map(
            (name) =>
              config[name].length > 0 && (
                <ChipListEditor key={name} {...listProps(name)} removeOnly />
              ),
          )}
        </div>
      </SettingGroup>
    </>
  );
}
