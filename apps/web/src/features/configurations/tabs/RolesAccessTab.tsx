import {
  type AdminConfiguration,
  ESN_DEFAULT_ROLE_MAP,
  type RoleMapping,
  USER_ROLES,
  type UserRole,
} from '@ga-app/shared';
import { RotateCcw } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/lib/api';
import { toUpdateConfigurationPayload, useConfigUsers, useUpdateConfig } from '../api';
import { ChipListEditor } from '../ChipListEditor';
import { SettingGroup, SettingRow } from '../SettingRows';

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

  const [administrators, setAdministrators] = useState<string[]>(config.administrators);
  const [gaCtAreAdministrators, setGaCtAreAdministrators] = useState(config.gaCtAreAdministrators);
  const [dashboardManagers, setDashboardManagers] = useState<string[]>(config.dashboardManagers);
  const [opportunitiesManagers, setOpportunitiesManagers] = useState<string[]>(
    config.opportunitiesManagers,
  );
  const [bannedUsers, setBannedUsers] = useState<string[]>(config.bannedUsers);
  const [allowedCountries, setAllowedCountries] = useState<string[]>(config.allowedCountries);
  const [allowedSections, setAllowedSections] = useState<string[]>(config.allowedSections);
  const [roleMappingDraft, setRoleMappingDraft] = useState<Record<UserRole, string>>(() =>
    toRoleMappingDraft(config.roleMapping),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setAdministrators(config.administrators);
    setGaCtAreAdministrators(config.gaCtAreAdministrators);
    setDashboardManagers(config.dashboardManagers);
    setOpportunitiesManagers(config.opportunitiesManagers);
    setBannedUsers(config.bannedUsers);
    setAllowedCountries(config.allowedCountries);
    setAllowedSections(config.allowedSections);
    setRoleMappingDraft(toRoleMappingDraft(config.roleMapping));
  }, [config]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (administrators.length === 0) {
      setErrorMessage(t('configurations.access.atLeastOneAdminError'));
      return;
    }

    const parsedRoleMapping = {} as RoleMapping;
    const emptyRoles: UserRole[] = [];
    for (const roleKey of USER_ROLES) {
      const patterns = (roleMappingDraft[roleKey] ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      if (patterns.length === 0) {
        emptyRoles.push(roleKey);
      } else {
        parsedRoleMapping[roleKey] = patterns;
      }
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
      await updateConfig.mutateAsync(
        toUpdateConfigurationPayload(config, {
          administrators,
          gaCtAreAdministrators,
          dashboardManagers,
          opportunitiesManagers,
          bannedUsers,
          allowedCountries,
          allowedSections,
          roleMapping: parsedRoleMapping,
        }),
      );
      notify(t('configurations.savedSuccess'), 'success');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'AT_LEAST_ONE_ADMIN_REQUIRED') {
        setErrorMessage(t('errors.AT_LEAST_ONE_ADMIN_REQUIRED'));
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to save access settings');
      }
    }
  };

  const suggestions = usersQuery.data?.users ?? [];

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-8">
      <SettingGroup
        title={t('configurations.access.signInTitle')}
        text={t('configurations.access.signInText')}
      >
        <div className="grid gap-6 p-4 md:grid-cols-2">
          <ChipListEditor
            label={t('configurations.access.allowedCountries')}
            placeholder={t('configurations.access.allowedCountriesPlaceholder')}
            items={allowedCountries}
            onChange={setAllowedCountries}
          />
          <ChipListEditor
            label={t('configurations.access.allowedSections')}
            placeholder={t('configurations.access.allowedSectionsPlaceholder')}
            items={allowedSections}
            onChange={setAllowedSections}
          />
          <ChipListEditor
            label={t('configurations.access.bannedUsers')}
            placeholder={t('configurations.access.addUserPlaceholder')}
            items={bannedUsers}
            onChange={setBannedUsers}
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
            onCheckedChange={setGaCtAreAdministrators}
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
            label={t('configurations.access.administrators')}
            placeholder={t('configurations.access.addUserPlaceholder')}
            items={administrators}
            onChange={setAdministrators}
            minItems={1}
            minItemsHint={t('configurations.access.atLeastOneAdminError')}
            suggestions={suggestions}
            normalizeLowercase
          />
          <ChipListEditor
            label={t('configurations.access.dashboardManagers')}
            placeholder={t('configurations.access.addUserPlaceholder')}
            items={dashboardManagers}
            onChange={setDashboardManagers}
            suggestions={suggestions}
            normalizeLowercase
          />
          <ChipListEditor
            label={t('configurations.access.opportunitiesManagers')}
            placeholder={t('configurations.access.addUserPlaceholder')}
            items={opportunitiesManagers}
            onChange={setOpportunitiesManagers}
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
                  value={roleMappingDraft[role] ?? ''}
                  onChange={(event) => {
                    const { value } = event.target;
                    setRoleMappingDraft((prev) => ({ ...prev, [role]: value }));
                  }}
                />
              </div>
            ))}
          </div>
          <Button
            variant="outline"
            onClick={() => {
              setRoleMappingDraft(toRoleMappingDraft(ESN_DEFAULT_ROLE_MAP));
              setErrorMessage(null);
            }}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t('configurations.access.resetRoleMapping')}
          </Button>
        </div>
      </details>

      {errorMessage && <Alert variant="error">{errorMessage}</Alert>}
      <Button type="submit" disabled={updateConfig.isPending}>
        {updateConfig.isPending ? t('common.saving') : t('common.save')}
      </Button>
    </form>
  );
}
