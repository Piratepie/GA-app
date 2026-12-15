import {
  type AdminConfiguration,
  ESN_DEFAULT_ROLE_MAP,
  type RoleMapping,
  USER_ROLES,
  type UserListItem,
  type UserRole,
  type VotingRules,
} from '@ga-app/shared';
import { Plus, RotateCcw, X } from 'lucide-react';
import { type FormEvent, useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/lib/api';
import { toUpdateConfigurationPayload, useConfigUsers, useUpdateConfig } from '../api';

function ChipListEditor({
  label,
  placeholder,
  items,
  onChange,
  minItems = 0,
  minItemsHint,
  suggestions = [],
  normalizeLowercase = false,
}: {
  label: string;
  placeholder: string;
  items: string[];
  onChange: (next: string[]) => void;
  minItems?: number;
  minItemsHint?: string;
  suggestions?: UserListItem[];
  normalizeLowercase?: boolean;
}) {
  const [draft, setDraft] = useState('');
  const inputId = useId();
  const listId = useId();

  const addValue = () => {
    const cleaned = normalizeLowercase ? draft.trim().toLowerCase() : draft.trim();
    if (!cleaned) return;
    if (items.some((existing) => existing.toLowerCase() === cleaned.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...items, cleaned]);
    setDraft('');
  };

  const removeValue = (val: string) => {
    if (items.length <= minItems) return;
    onChange(items.filter((item) => item !== val));
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={inputId}>{label}</Label>
      <div className="flex gap-2">
        <Input
          id={inputId}
          list={suggestions.length > 0 ? listId : undefined}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addValue();
            }
          }}
          placeholder={placeholder}
        />
        {suggestions.length > 0 && (
          <datalist id={listId}>
            {suggestions.map((u) => (
              <option key={u.id} value={u.id}>
                {u.firstName} {u.lastName} ({u.country || u.email})
              </option>
            ))}
          </datalist>
        )}
        <Button variant="outline" onClick={addValue} aria-label={`Add to ${label}`}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => {
          const canRemove = items.length > minItems;
          return (
            <Badge key={item} variant="secondary" className="gap-1.5 py-1 pr-1.5 pl-3 text-xs">
              <span>{item}</span>
              <button
                type="button"
                disabled={!canRemove}
                aria-disabled={!canRemove}
                aria-label={`Remove ${item} from ${label}`}
                onClick={() => removeValue(item)}
                className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full hover:bg-black/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </Badge>
          );
        })}
        {items.length === 0 && <span className="text-xs text-muted-foreground">None</span>}
      </div>
      {minItems > 0 && items.length <= minItems && minItemsHint && (
        <p className="text-xs text-muted-foreground">{minItemsHint}</p>
      )}
    </div>
  );
}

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
  const [votingRules, setVotingRules] = useState<VotingRules>(config.votingRules);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setAdministrators(config.administrators);
    setDashboardManagers(config.dashboardManagers);
    setOpportunitiesManagers(config.opportunitiesManagers);
    setBannedUsers(config.bannedUsers);
    setAllowedCountries(config.allowedCountries);
    setAllowedSections(config.allowedSections);
    setRoleMappingDraft(toRoleMappingDraft(config.roleMapping));
    setVotingRules(config.votingRules);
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
          roles: emptyRoles.join(', '),
        }),
      );
      return;
    }

    try {
      await updateConfig.mutateAsync(
        toUpdateConfigurationPayload(config, {
          administrators,
          dashboardManagers,
          opportunitiesManagers,
          bannedUsers,
          allowedCountries,
          allowedSections,
          roleMapping: parsedRoleMapping,
          votingRules,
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
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
      {errorMessage && <Alert variant="error">{errorMessage}</Alert>}

      <Card>
        <CardHeader>
          <CardTitle>{t('configurations.access.rolesCardTitle')}</CardTitle>
          <CardDescription>{t('configurations.access.rolesCardDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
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
          <ChipListEditor
            label={t('configurations.access.bannedUsers')}
            placeholder={t('configurations.access.addUserPlaceholder')}
            items={bannedUsers}
            onChange={setBannedUsers}
            suggestions={suggestions}
            normalizeLowercase
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('configurations.access.loginRestrictionsTitle')}</CardTitle>
          <CardDescription>
            {t('configurations.access.loginRestrictionsDescription')}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle>{t('configurations.access.roleMappingTitle')}</CardTitle>
            <CardDescription>{t('configurations.access.roleMappingDescription')}</CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setRoleMappingDraft(toRoleMappingDraft(ESN_DEFAULT_ROLE_MAP));
              setErrorMessage(null);
            }}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t('configurations.access.resetRoleMapping')}
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {USER_ROLES.map((roleKey) => {
            const inputId = `role-map-${roleKey}`;
            const rawValue = roleMappingDraft[roleKey] ?? '';
            return (
              <div key={roleKey} className="space-y-1.5">
                <Label htmlFor={inputId} className="font-mono text-xs">
                  {roleKey}
                </Label>
                <Input
                  id={inputId}
                  value={rawValue}
                  onChange={(e) => {
                    const nextValue = e.target.value;
                    setRoleMappingDraft((prev) => ({
                      ...prev,
                      [roleKey]: nextValue,
                    }));
                  }}
                />
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('configurations.access.votingRulesTitle')}</CardTitle>
          <CardDescription>{t('configurations.access.votingRulesDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <label
                htmlFor="vr-exclude-abstentions"
                className="block cursor-pointer text-sm font-semibold text-foreground"
              >
                {t('configurations.access.excludeAbstentions')}
              </label>
              <p className="text-xs text-muted-foreground">
                {t('configurations.access.excludeAbstentionsDesc')}
              </p>
            </div>
            <Switch
              id="vr-exclude-abstentions"
              checked={votingRules.excludeAbstentions}
              onCheckedChange={(checked) =>
                setVotingRules((prev) => ({ ...prev, excludeAbstentions: checked }))
              }
              aria-label={t('configurations.access.excludeAbstentions')}
            />
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <label
                htmlFor="vr-simple-strict"
                className="block cursor-pointer text-sm font-semibold text-foreground"
              >
                {t('configurations.access.simpleStrict')}
              </label>
              <p className="text-xs text-muted-foreground">
                {t('configurations.access.simpleStrictDesc')}
              </p>
            </div>
            <Switch
              id="vr-simple-strict"
              checked={votingRules.simpleStrict}
              onCheckedChange={(checked) =>
                setVotingRules((prev) => ({ ...prev, simpleStrict: checked }))
              }
              aria-label={t('configurations.access.simpleStrict')}
            />
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <label
                htmlFor="vr-two-thirds-inclusive"
                className="block cursor-pointer text-sm font-semibold text-foreground"
              >
                {t('configurations.access.twoThirdsInclusive')}
              </label>
              <p className="text-xs text-muted-foreground">
                {t('configurations.access.twoThirdsInclusiveDesc')}
              </p>
            </div>
            <Switch
              id="vr-two-thirds-inclusive"
              checked={votingRules.twoThirdsInclusive}
              onCheckedChange={(checked) =>
                setVotingRules((prev) => ({ ...prev, twoThirdsInclusive: checked }))
              }
              aria-label={t('configurations.access.twoThirdsInclusive')}
            />
          </div>
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={updateConfig.isPending}>
            {updateConfig.isPending ? t('common.saving') : t('configurations.access.saveAccess')}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
