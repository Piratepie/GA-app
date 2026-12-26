import {
  type AdminConfiguration,
  ESN_DEFAULT_ROLE_MAP,
  type ListChange,
  type RoleMapping,
  type UpdateConfigurationInput,
  USER_ROLES,
  type UserRole,
} from '@ga-app/shared';
import { RotateCcw } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useConfigUsers, useUpdateConfig } from '../api';
import { ChipListEditor } from '../ChipListEditor';
import { changeOf, NO_CHANGE, withChange } from '../listChange';
import { SettingGroup, SettingRow } from '../SettingRows';

type ListName =
  | 'administrators'
  | 'dashboardManagers'
  | 'opportunitiesManagers'
  | 'bannedUsers'
  | 'allowedCountries'
  | 'allowedSections';

function toRoleMappingDraft(mapping: RoleMapping): Record<UserRole, string> {
  const draft = {} as Record<UserRole, string>;
  for (const roleKey of USER_ROLES) {
    draft[roleKey] = (mapping[roleKey] ?? []).join(', ');
  }
  return draft;
}

export function RolesAccessTab({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const updateConfig = useUpdateConfig();
  const usersQuery = useConfigUsers('');

  // Only what somebody changed here, so that a ban or a new administrator from somebody else stays.
  const [listChanges, setListChanges] = useState<Partial<Record<ListName, ListChange>>>({});
  const [teamSwitch, setTeamSwitch] = useState<boolean>();
  const [patterns, setPatterns] = useState<Partial<Record<UserRole, string>>>({});
  const gaCtAreAdministrators = teamSwitch ?? config.gaCtAreAdministrators;
  const savedPatterns = toRoleMappingDraft(config.roleMapping);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmingOpenLogin, setConfirmingOpenLogin] = useState(false);
  const messageOf = useErrorMessage();

  const listProps = (name: ListName) => ({
    label: t(`configurations.access.${name}`),
    items: withChange(config[name], listChanges[name] ?? NO_CHANGE),
    onChange: (edited: string[]) =>
      setListChanges((prev) => ({ ...prev, [name]: changeOf(config[name], edited) })),
  });

  const limits = [...listProps('allowedCountries').items, ...listProps('allowedSections').items];
  const opensLogin =
    limits.length === 0 && config.allowedCountries.length + config.allowedSections.length > 0;

  const save = async (openLoginConfirmed?: true) => {
    setErrorMessage(null);

    const roleMapping: UpdateConfigurationInput['roleMapping'] = {};
    const emptyRoles: UserRole[] = [];
    for (const role of USER_ROLES) {
      const typed = patterns[role];
      if (typed === undefined) continue;
      const list = typed
        .split(',')
        .map((pattern) => pattern.trim())
        .filter(Boolean);
      if (list.length === 0) emptyRoles.push(role);
      else roleMapping[role] = list;
    }

    if (emptyRoles.length > 0) {
      setErrorMessage(
        t('configurations.access.roleMappingEmptyError', {
          roles: emptyRoles.map((role) => t(`roles.${role}`)).join(', '),
        }),
      );
      return;
    }

    try {
      await updateConfig.mutateAsync({
        ...listChanges,
        roleMapping,
        gaCtAreAdministrators: teamSwitch,
        openLoginConfirmed,
      });
      setListChanges({});
      setTeamSwitch(undefined);
      setPatterns({});
      notify(t('configurations.savedSuccess'), 'success');
    } catch (err) {
      setErrorMessage(messageOf(err));
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (opensLogin) setConfirmingOpenLogin(true);
    else void save();
  };

  const suggestions = usersQuery.data?.users ?? [];

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <SettingGroup
        title={t('configurations.access.signInTitle')}
        text={t('configurations.access.signInText')}
      >
        <div className="grid gap-6 p-4 md:grid-cols-2">
          <ChipListEditor
            {...listProps('allowedCountries')}
            placeholder={t('configurations.access.allowedCountriesPlaceholder')}
          />
          <ChipListEditor
            {...listProps('allowedSections')}
            placeholder={t('configurations.access.allowedSectionsPlaceholder')}
          />
          <ChipListEditor
            {...listProps('bannedUsers')}
            placeholder={t('configurations.access.addUserPlaceholder')}
            suggestions={suggestions}
            normalizeLowercase
          />
        </div>
      </SettingGroup>

      <SettingGroup
        title={t('configurations.access.managersTitle')}
        text={t('configurations.access.managersText')}
      >
        <SettingRow
          id="ga-ct-administrators"
          label={t('configurations.access.gaCtAdministrators')}
          hint={t('configurations.access.gaCtAdministratorsHint')}
        >
          <Switch
            id="ga-ct-administrators"
            checked={gaCtAreAdministrators}
            onCheckedChange={setTeamSwitch}
          />
        </SettingRow>
        <div className="grid gap-6 p-4 md:grid-cols-2">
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
          <ChipListEditor
            {...listProps('dashboardManagers')}
            placeholder={t('configurations.access.addUserPlaceholder')}
            suggestions={suggestions}
            normalizeLowercase
          />
          <ChipListEditor
            {...listProps('opportunitiesManagers')}
            placeholder={t('configurations.access.addUserPlaceholder')}
            suggestions={suggestions}
            normalizeLowercase
          />
        </div>
      </SettingGroup>

      <details className="rounded-xl border border-border px-4 py-2">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
          {t('configurations.access.roleMappingTitle')}
        </summary>
        <div className="space-y-4 pt-1 pb-3">
          <p className="max-w-2xl text-sm text-muted-foreground">
            {t('configurations.access.roleMappingDescription')}
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            {USER_ROLES.map((role) => (
              <div key={role} className="space-y-1.5">
                <Label htmlFor={`role-map-${role}`}>{t(`roles.${role}`)}</Label>
                <Input
                  id={`role-map-${role}`}
                  value={patterns[role] ?? savedPatterns[role]}
                  onChange={(event) => {
                    const { value } = event.target;
                    setPatterns((prev) => ({ ...prev, [role]: value }));
                  }}
                />
              </div>
            ))}
          </div>
          <Button
            variant="outline"
            onClick={() => {
              setPatterns(toRoleMappingDraft(ESN_DEFAULT_ROLE_MAP));
              setErrorMessage(null);
            }}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t('configurations.access.resetRoleMapping')}
          </Button>
        </div>
      </details>

      <ConfirmDialog
        open={confirmingOpenLogin}
        title={t('configurations.access.openLoginTitle')}
        description={t('configurations.access.openLoginText')}
        confirmLabel={t('configurations.setup.confirmLogin')}
        destructive
        onConfirm={() => save(true)}
        onClose={() => setConfirmingOpenLogin(false)}
      />
      {errorMessage && <Alert variant="error">{errorMessage}</Alert>}
      <Button type="submit" disabled={updateConfig.isPending}>
        {updateConfig.isPending ? t('common.saving') : t('common.save')}
      </Button>
    </form>
  );
}
